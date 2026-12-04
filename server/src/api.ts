// The game's HTTP API, under /api. Players are guests: POST /api/guest hands a browser a random token, which it
// sends back as "Authorization: Bearer <token>"; the database keeps only the token's SHA-256.
//
//   GET  /api/health                                       -> {ok, db}
//   GET  /api/catalog                     -> {disabledCharacters, disabledMaps, disabledModes, art}
//   GET  /api/art/characters/<code>.png                    -> a fairy's spritesheet (?v= its art version)
//   GET  /api/art/monsters/<code>.png                      -> a map's monster sheet
//   POST /api/guest                {name?}                 -> {id, name, token}
//   GET  /api/leaderboard/endless?limit=                   -> [entry]
//   GET  /api/replays/<code>                               -> replay
//   GET  /api/chat/world?after=&limit=                     -> [message] (oldest first, newer than `after`)
//   GET  /api/me                -> {id, name, progress, settings, endless, look}  ({data, savedAt} | null; rank | null)
//   PUT  /api/me                   {name}                  -> {id, name}
//   PUT  /api/me/settings          {data, savedAt}         -> {data, savedAt}   (the newer of the two copies)
//   PUT  /api/me/look              {avatar, frame, bubble} -> look      (each must be open to the player)
//   POST /api/results              {replay}                -> {progress, trophyDelta, unlocked, …, code, rank}
//   POST /api/me/reset                                     -> {progress}
//   GET  /api/me/matches?limit=                            -> [match]
//   GET  /api/me/history?limit=                            -> [match or Endless run, with its replay's code]
//   GET  /api/me/ranking?limit=&board=                     -> {top, me, players}  (the trophy ranking; board=friends:
//                                                             the player and their friends only)
//   GET  /api/me/replays?limit=                            -> [replay summary]
//   POST /api/chat/world           {body}                  -> message   (cleaned and masked; 429 if too fast)
//   POST /api/me/presence          {where}                 -> {ok}      (online | lobby | match; every ~25 s, for a
//                                                             game without a live connection: see presence.ts)
//   GET  /api/me/friends                                   -> {code, friends, incoming, outgoing, blocked, …}
//   POST /api/me/friends           {query}                 -> {result, name}  (a name or friend code: asks them)
//   POST /api/me/friends/<id>/accept|decline|cancel|gift|block                    -> {ok} ({stardust} for a gift)
//   PUT  /api/me/friends/<id>/favorite {favorite}          -> {ok}
//   DELETE /api/me/friends/<id>                            -> {ok}      (no longer friends)
//   DELETE /api/me/blocks/<id>                             -> {ok}      (unblocked)
//   GET  /api/guilds?q=&filter=&sort=&page=               -> {guilds, total, page, pages}  (all|open|room; rank|war|level)
//   GET  /api/guilds/top?limit=                            -> {guilds, total}  (the guild ranking, by members' trophies)
//   GET  /api/guilds/<id>                                  -> guild, its notice and members
//   GET  /api/me/guild                                     -> {guild (yours, in full) | null, asked}
//   POST /api/me/guild             {name, tag, motto, open, banner} -> {id}   (make one; you lead it)
//   PUT  /api/me/guild             {notice, motto, open, banner, name, tag}   -> {ok}
//   POST /api/me/guild/join/<id>                           -> {result: joined | asked}
//   DELETE /api/me/guild/requests/<id>                     -> {ok}      (take back a request to join)
//   POST /api/me/guild/requests/<player>/accept|decline    -> {ok}
//   POST /api/me/guild/members/<player>/promote|demote|kick|transfer -> {ok}
//   POST /api/me/guild/leave|disband|gift                  -> {ok} ({stardust} for the gift)
//   PUT  /api/me/guild/focus       {skill}                 -> {ok}  (leader, officers: the skill to cooperate on)
//   POST /api/me/guild/cooperate   {times}                 -> {done, code, level}  (crests into the focus skill)
//   GET  /api/me/guild/chat?after=&limit=                  -> [message]
//   POST /api/me/guild/chat        {body}                  -> message
//   GET  /api/me/direct/<id>?after=&limit=                 -> [message] (private messages with a friend)
//   POST /api/me/direct/<id>       {body}                  -> message
//
// The server decides progress: a browser can't send its own. A finished game is sent as its replay, which the
// server plays through again (the verifier, the game's own simulation) to work out what it earned; only then does
// it count toward trophies, unlocks, the Endless best and the leaderboard. A game with a fairy or on a map that's
// switched off (the characters and maps tables) isn't counted.
import { createHash, randomBytes } from 'node:crypto';
import express from 'express';
import type { NextFunction, Request, Response, Router } from 'express';
import { CHAT_MAX, cleanChat } from './chat-filter';
import { HttpError } from './http-error';
import type { Catalog } from './catalog';
import type { FriendsStore } from './friends-store';
import type { GuildsStore } from './guilds-store';
import { checkIn } from './presence';
import type { ChannelRef, PlayerRef, Store } from './store';
import type { Turns } from './turns';
import type { Verifier } from './verifier';
import { BUBBLES, FRAMES } from '@/data/looks';
import { fairyOpen, freshProgress } from '@/game/rewards';
import type { PlayerLook, Progress, ResultResponse } from '@/types';

const MAX_BODY = '64kb';
const MAX_REPLAY = '4mb';
const MAX_SETTINGS = '16kb';
const GUESTS_PER_HOUR = 30;
/** Finished games a player can send in an hour (each is played through again). */
const RESULTS_PER_HOUR = 240;

/** What the API works with. */
export interface ApiDeps {
    store: Store | null;
    friends: FriendsStore | null;
    guilds: GuildsStore | null;
    verifier: Verifier | null;
    catalog: Catalog;
    turns: Turns;
    /** Send news to the players' open games at once (the relay's live connections). */
    notify: (ids: number[], msg: object) => void;
}

/** SHA-256 of a token, as stored. */
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

/** A finite number clamped to [lo, hi], or the fallback. */
function num(v: unknown, lo: number, hi: number, fallback = 0): number {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/** A whole number clamped to [lo, hi]. */
const int = (v: unknown, lo: number, hi: number, fallback = 0) => Math.round(num(v, lo, hi, fallback));

/** A display name: printable, trimmed, 1 to 24 characters. */
function playerName(v: unknown): string {
    const s = String(v ?? '')
        // eslint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f<>]/g, '')
        .trim()
        .slice(0, 24);
    if (!s) throw new HttpError(400, 'Bad name');
    return s;
}

/** A name for a new guest. */
const guestName = () => `Guest-${randomBytes(2).toString('hex').toUpperCase()}`;

/** A request's JSON body as an object (empty when there was none). */
const body = (req: Request) => (req.body ?? {}) as Record<string, unknown>;

/** The `limit` query parameter, 1 to `max`. */
const limitOf = (req: Request, def: number, max: number) => int(req.query.limit ?? def, 1, max, def);

/** Why a look can't be worn by a player with this progress (a fairy not unlocked, a style not reached), or null. */
function lookRefusal(p: Progress, look: PlayerLook): string | null {
    if (!fairyOpen(p, look.avatar)) return 'That fairy is locked';
    const frame = FRAMES.find(f => f.id === look.frame),
        bubble = BUBBLES.find(b => b.id === look.bubble);
    if (!frame || !bubble) return 'No such style';
    const best = p.bestTrophies ?? 0;
    if (best < frame.trophies || best < bubble.trophies) return 'Reach more trophies to wear that';
    return null;
}

/** The least time between one player's messages (ms), and the most they may post a minute. */
const CHAT_GAP = 1500;
const CHAT_PER_MINUTE = 12;

/** The chat channel a request names, or a 404 (unknown, switched off or deleted). */
async function chatChannel(s: Store, req: Request): Promise<ChannelRef> {
    const code = String(req.params.channel);
    // Private messages have routes of their own; nobody reads the direct channel whole.
    const id = code === 'direct' || code === 'guild' ? null : await s.channelId(code);
    if (id == null) throw new HttpError(404, 'No such chat channel');
    return { code, id };
}

/** The player a token belongs to (a WebSocket sends one to be known), or null. */
export async function playerForToken(store: Store, token: unknown): Promise<PlayerRef | null> {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,128}$/.test(token)) return null;
    return store.playerByToken(hashToken(token));
}

/** The /api router. */
export function apiRouter({ store, friends, guilds, verifier, catalog, turns, notify }: ApiDeps): Router {
    const api = express.Router();
    /** Guests made per address in the current hour, and games sent per player. */
    const made = new Map<string, number>();
    const sent = new Map<string, number>();
    /** When each player last posted to chat (ms), over the last minute. */
    const chatSent = new Map<number, number[]>();
    let hour = 0;
    const small = express.json({ limit: MAX_BODY });

    /** The current hour; the counts start again with each. */
    const thisHour = () => {
        const h = Math.floor(Date.now() / 3.6e6);
        if (h !== hour) {
            hour = h;
            made.clear();
            sent.clear();
        }
        return h;
    };

    /** The store, or a 503 when there's no database. */
    const db = (): Store => {
        if (!store) throw new HttpError(503, 'No database');
        return store;
    };

    /** The friends store, or a 503 when there's no database. */
    const social = (): FriendsStore => {
        if (!friends) throw new HttpError(503, 'No database');
        return friends;
    };

    /** The guilds store, or a 503 when there's no database. */
    const halls = (): GuildsStore => {
        if (!guilds) throw new HttpError(503, 'No database');
        return guilds;
    };

    /** The other player a friends route names (`:id`). */
    const other = (req: Request) => int(req.params.id, 1, 4e9, 0) || 0;

    /** Check a player may post another message (at most one every CHAT_GAP ms, CHAT_PER_MINUTE a minute). */
    const pace = (id: number) => {
        const now = Date.now();
        const sent = (chatSent.get(id) ?? []).filter(t => now - t < 60_000);
        if (sent.length && now - sent[sent.length - 1] < CHAT_GAP) throw new HttpError(429, 'Slow down a little');
        if (sent.length >= CHAT_PER_MINUTE) throw new HttpError(429, 'Too many messages; wait a moment');
        sent.push(now);
        chatSent.set(id, sent);
    };

    /** The signed-in player (set by the auth step before the routes that need one). */
    const me = (res: Response) => res.locals.player as PlayerRef;

    /** Check a finished game and count it: the progress it makes, the replay, and the history or leaderboard. */
    async function countResult(s: Store, p: PlayerRef, replay: unknown): Promise<ResultResponse> {
        const r = replay as { rounds?: unknown; at?: unknown; sim?: unknown } | null;
        if (!r || typeof r !== 'object' || !Array.isArray(r.rounds)) throw new HttpError(400, 'Bad replay');
        if (!verifier) throw new HttpError(503, 'The server cannot check games yet (build the game)');
        const key = `${thisHour()}:${p.id}`;
        const n = (sent.get(key) ?? 0) + 1;
        sent.set(key, n);
        if (n > RESULTS_PER_HOUR) throw new HttpError(429, 'Too many games sent; try later');
        const recorded = int(r.at, 0, 8.64e15);
        if (recorded && (await s.hasReplay(p.id, recorded))) throw new HttpError(409, 'Already counted');
        const saved = await s.getProgress(p.id);
        const v = await verifier.verify(replay, saved?.data ?? null, catalog.off());
        if (!v.ok) throw new HttpError(422, v.error, !!v.stale);
        await s.setProgress(p.id, v.progress);
        const kept = await s.addReplay(p.id, {
            mode: v.outcome.mode,
            map: v.map,
            version: String(r.sim ?? '').slice(0, 16),
            seconds: v.seconds,
            recorded: recorded || null,
            data: replay,
        });
        let rank = null;
        if (v.outcome.mode === 'endless') {
            rank = await s.addEndless(p.id, {
                seconds: v.outcome.endless?.seconds ?? 0,
                guardians: v.outcome.endless?.guardians ?? 0,
                fairy: v.fairies[0],
                map: v.map,
                bestChain: v.outcome.bestChain,
                replayId: kept.id,
            });
        } else {
            const [won, lost] = v.outcome.wins;
            await s.addMatch(p.id, {
                mode: v.outcome.mode,
                map: v.map,
                fairy: v.fairies[0],
                rivalFairy: v.fairies[1],
                roundsWon: won,
                roundsLost: lost,
                won: won > lost,
                bestChain: v.outcome.bestChain,
                trophyDelta: v.trophyDelta,
                seconds: v.seconds,
                replayId: kept.id,
            });
        }
        return {
            progress: v.progress,
            outcome: v.outcome,
            trophyDelta: v.trophyDelta,
            unlocked: v.unlocked,
            newStages: v.newStages,
            endlessNew: v.endlessNew,
            code: kept.code,
            rank,
        };
    }

    // Answers are never cached, and CORS is open: the API takes a bearer token, never cookies.
    api.use((req, res, next) => {
        res.set({ 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
        if (req.method !== 'OPTIONS') return next();
        res.set({
            'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
            'access-control-allow-headers': 'authorization, content-type',
            'access-control-max-age': '86400',
        });
        res.status(204).end();
    });

    api.get('/health', (_req, res) => {
        res.json({ ok: true, db: store?.kind ?? null });
    });
    api.get('/catalog', (_req, res) => {
        res.json(catalog.response());
    });
    // The pictures: their URLs carry the art's version, so a browser keeps each for good.
    api.get('/art/:kind/:file', async (req, res) => {
        const m = /^([a-z0-9_-]{1,16})\.png$/.exec(String(req.params.file));
        const kind = String(req.params.kind);
        if (!m || (kind !== 'characters' && kind !== 'monsters')) throw new HttpError(404, 'No such picture');
        const s = db();
        const png = kind === 'characters' ? await s.characterSheet(m[1]) : await s.monsterSheet(m[1]);
        if (!png) throw new HttpError(404, 'No such picture');
        res.set({ 'content-type': 'image/png', 'cache-control': 'public, max-age=31536000, immutable' });
        res.send(png);
    });
    api.post('/guest', small, async (req, res) => {
        const s = db();
        thisHour();
        const ip = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '')
            .split(',')[0]
            .trim();
        const n = (made.get(ip) ?? 0) + 1;
        made.set(ip, n);
        if (n > GUESTS_PER_HOUR) throw new HttpError(429, 'Too many new players from here; try later');
        const name = body(req).name;
        const token = randomBytes(32).toString('base64url');
        const p = await s.createPlayer(hashToken(token), name ? playerName(name) : guestName());
        res.status(201).json({ ...p, token });
    });
    api.get('/leaderboard/endless', async (req, res) => {
        res.json(await db().leaderboard(limitOf(req, 10, 100)));
    });
    api.get('/replays/:code', async (req, res) => {
        const code = String(req.params.code);
        const r = /^[A-Z0-9]{10}$/.test(code) ? await db().getReplay(code) : null;
        if (!r) throw new HttpError(404, 'No such replay');
        res.json(r);
    });

    api.get('/chat/:channel', async (req, res) => {
        const channel = await chatChannel(db(), req);
        res.json(await db().chat(channel, int(req.query.after, 0, Number.MAX_SAFE_INTEGER), limitOf(req, 50, 100)));
    });

    api.get('/guilds', async (req, res) => {
        const str = (v: unknown) => (typeof v === 'string' ? v : '');
        res.json(
            await halls().list(
                str(req.query.q).slice(0, 24),
                str(req.query.filter),
                str(req.query.sort),
                int(req.query.page, 1, 1000, 1),
                int(req.query.per, 1, 20, 10),
            ),
        );
    });
    api.get('/guilds/top', async (req, res) => {
        res.json(await halls().top(limitOf(req, 100, 100)));
    });
    api.get('/guilds/:id', async (req, res) => {
        res.json(await halls().detail(int(req.params.id, 1, 4e9, 0)));
    });

    // Everything below is a player's own: the bearer token says whose.
    api.use(async (req: Request, res: Response, next: NextFunction) => {
        const m = /^Bearer\s+([A-Za-z0-9_-]{20,128})$/.exec(req.headers.authorization ?? '');
        const p = m ? await db().playerByToken(hashToken(m[1])) : null;
        if (!p) throw new HttpError(401, 'Unknown player');
        res.locals.player = p;
        next();
    });

    api.get('/me', async (_req, res) => {
        const s = db(),
            p = me(res);
        const [progress, settings, endless, look] = await Promise.all([
            s.getProgress(p.id),
            s.getSettings(p.id),
            s.endlessRank(p.id),
            s.lookOf(p.id),
        ]);
        res.json({ ...p, progress, settings, endless, look });
    });
    api.put('/me', small, async (req, res) => {
        const p = me(res);
        const name = playerName(body(req).name);
        await db().rename(p.id, name);
        res.json({ id: p.id, name });
    });
    api.put('/me/look', small, async (req, res) => {
        const s = db(),
            p = me(res),
            b = body(req);
        const progress = (await s.getProgress(p.id))?.data ?? freshProgress();
        const look = { avatar: String(b.avatar ?? ''), frame: String(b.frame ?? ''), bubble: String(b.bubble ?? '') };
        const why = lookRefusal(progress, look);
        if (why) throw new HttpError(403, why);
        await s.setLook(p.id, look);
        res.json(look);
    });
    api.put('/me/settings', express.json({ limit: MAX_SETTINGS }), async (req, res) => {
        const b = body(req);
        if (!b.data || typeof b.data !== 'object') throw new HttpError(400, 'Bad settings');
        res.json(await db().putSettings(me(res).id, b.data, int(b.savedAt, 0, 8.64e15)));
    });
    api.post('/results', express.json({ limit: MAX_REPLAY }), async (req, res) => {
        const s = db(),
            p = me(res);
        res.status(201).json(await turns.run(p.id, () => countResult(s, p, body(req).replay)));
    });
    api.post('/me/reset', async (_req, res) => {
        const s = db(),
            p = me(res);
        const progress: Progress = freshProgress();
        await turns.run(p.id, () => s.setProgress(p.id, progress));
        res.json({ progress });
    });
    api.get('/me/matches', async (req, res) => {
        res.json(await db().recentMatches(me(res).id, limitOf(req, 20, 200)));
    });
    api.get('/me/history', async (req, res) => {
        res.json(await db().history(me(res).id, limitOf(req, 30, 200)));
    });
    api.get('/me/ranking', async (req, res) => {
        res.json(await db().ranking(me(res).id, limitOf(req, 50, 200), req.query.board === 'friends'));
    });
    api.post('/chat/:channel', small, async (req, res) => {
        const channel = await chatChannel(db(), req),
            p = me(res);
        const text = cleanChat(body(req).body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        pace(p.id);
        res.status(201).json(await db().addChat(p, channel, text));
    });

    // Friends: presence, the list, requests, blocks, favourites, gifts and private messages.
    api.post('/me/presence', small, (req, res) => {
        const w = body(req).where,
            where = typeof w === 'string' ? w : '';
        checkIn(me(res).id, where === 'lobby' || where === 'match' ? where : 'online');
        res.json({ ok: true });
    });
    api.get('/me/friends', async (_req, res) => {
        res.json(await social().list(me(res).id));
    });
    api.post('/me/friends', small, async (req, res) => {
        const raw = body(req).query,
            q = (typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '').slice(0, 40);
        if (!q.trim()) throw new HttpError(400, 'Type a name or an ID');
        const f = social(),
            found = await f.find(q);
        res.status(201).json(await f.request(me(res).id, found.id, found.name));
        notify([found.id], { t: 'friends' });
    });
    api.post('/me/friends/:id/:action', async (req, res) => {
        const f = social(),
            id = me(res).id,
            them = other(req);
        if (!them) throw new HttpError(404, 'No such player');
        switch (String(req.params.action)) {
            case 'accept':
                await f.accept(id, them);
                break;
            case 'decline':
                await f.decline(id, them);
                break;
            case 'cancel':
                await f.cancel(id, them);
                break;
            case 'block':
                await f.block(id, them);
                break;
            case 'gift':
                res.json(await f.gift(id, them));
                notify([them], { t: 'friends' });
                return;
            default:
                throw new HttpError(404, 'Not found');
        }
        res.json({ ok: true });
        notify([them], { t: 'friends' });
    });
    api.put('/me/friends/:id/favorite', small, async (req, res) => {
        await social().favorite(me(res).id, other(req), !!body(req).favorite);
        res.json({ ok: true });
    });
    api.delete('/me/friends/:id', async (req, res) => {
        const them = other(req);
        await social().remove(me(res).id, them);
        res.json({ ok: true });
        notify([them], { t: 'friends' });
    });
    api.delete('/me/blocks/:id', async (req, res) => {
        await social().unblock(me(res).id, other(req));
        res.json({ ok: true });
    });
    // Guilds: the player's own, making one, joining, managing it, its gift and its chat.
    api.get('/me/guild', async (_req, res) => {
        res.json(await halls().me(me(res).id));
    });
    api.post('/me/guild', small, async (req, res) => {
        res.status(201).json(await halls().create(me(res).id, body(req)));
    });
    api.put('/me/guild', small, async (req, res) => {
        await halls().update(me(res).id, body(req));
        res.json({ ok: true });
    });
    api.post('/me/guild/join/:id', async (req, res) => {
        res.json(await halls().join(me(res).id, other(req)));
    });
    api.delete('/me/guild/requests/:id', async (req, res) => {
        await halls().cancel(me(res).id, other(req));
        res.json({ ok: true });
    });
    api.post('/me/guild/requests/:id/:answer', async (req, res) => {
        const answer = String(req.params.answer);
        if (answer !== 'accept' && answer !== 'decline') throw new HttpError(404, 'Not found');
        await halls().answer(me(res).id, other(req), answer === 'accept');
        res.json({ ok: true });
    });
    api.post('/me/guild/members/:id/:action', async (req, res) => {
        await halls().manage(me(res).id, other(req), String(req.params.action));
        res.json({ ok: true });
    });
    api.post('/me/guild/leave', async (_req, res) => {
        await halls().leave(me(res).id);
        res.json({ ok: true });
    });
    api.post('/me/guild/disband', async (_req, res) => {
        await halls().disband(me(res).id);
        res.json({ ok: true });
    });
    api.post('/me/guild/gift', async (_req, res) => {
        res.json(await halls().claimGift(me(res).id));
    });
    api.put('/me/guild/focus', small, async (req, res) => {
        await halls().setFocus(me(res).id, body(req).skill);
        res.json({ ok: true });
    });
    api.post('/me/guild/cooperate', small, async (req, res) => {
        res.json(await halls().cooperate(me(res).id, body(req).times));
    });
    api.get('/me/guild/chat', async (req, res) => {
        const channel = await db().channelId('guild');
        if (channel == null) throw new HttpError(404, 'Guild chat is switched off');
        const after = int(req.query.after, 0, Number.MAX_SAFE_INTEGER);
        res.json(await halls().chat(me(res).id, channel, after, limitOf(req, 50, 100)));
    });
    api.post('/me/guild/chat', small, async (req, res) => {
        const channel = await db().channelId('guild');
        if (channel == null) throw new HttpError(404, 'Guild chat is switched off');
        const p = me(res);
        const text = cleanChat(body(req).body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        pace(p.id);
        res.status(201).json(await halls().post(p.id, channel, text));
    });
    api.get('/me/direct/:id', async (req, res) => {
        const channel = await db().channelId('direct');
        if (channel == null) throw new HttpError(404, 'Private messages are switched off');
        const id = me(res).id,
            them = other(req),
            f = social();
        if (!(await f.areFriends(id, them))) throw new HttpError(403, 'You can only message friends');
        res.json(
            await f.direct(id, them, channel, int(req.query.after, 0, Number.MAX_SAFE_INTEGER), limitOf(req, 50, 100)),
        );
    });
    api.post('/me/direct/:id', small, async (req, res) => {
        const channel = await db().channelId('direct');
        if (channel == null) throw new HttpError(404, 'Private messages are switched off');
        const p = me(res);
        const text = cleanChat(body(req).body);
        if (!text) throw new HttpError(400, `Say something (up to ${CHAT_MAX} characters)`);
        pace(p.id);
        const them = other(req);
        res.status(201).json(await social().send(p.id, them, channel, text));
        notify([them], { t: 'dm', from: p.id });
    });
    api.get('/me/replays', async (req, res) => {
        res.json(await db().listReplays(me(res).id, limitOf(req, 20, 200)));
    });
    // The old ways of sending progress and results: the server works them out itself now.
    const gone = () => {
        throw new HttpError(410, 'Send finished games to /api/results; the server works out progress');
    };
    api.put('/me/progress', gone);
    api.post(['/matches', '/endless', '/replays'], gone);

    api.use(() => {
        throw new HttpError(404, 'Not found');
    });
    api.use((e: unknown, _req: Request, res: Response, _next: NextFunction) => {
        const err = e as { status?: number; type?: string };
        if (e instanceof HttpError) {
            res.status(e.status).json({ error: e.message, ...(e.stale ? { stale: true } : {}) });
        } else if (err.type === 'entity.too.large') {
            res.status(413).json({ error: 'Too large' });
        } else if (err.type === 'entity.parse.failed') {
            res.status(400).json({ error: 'Bad JSON' });
        } else {
            console.error('API error:', e);
            res.status(500).json({ error: 'Server error' });
        }
    });
    return api;
}
