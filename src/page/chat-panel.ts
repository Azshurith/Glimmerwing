// The lobby's chat panel (#chat in index.template.html): World chat, and private messages with friends on the
// Friends tab (a row of friends to pick from, then the conversation), with tabs for the channels coming next (Lobby,
// Guild). Each message shows its writer's avatar in their frame, and sits in their bubble;
// Style opens a picker for the player's own (any fairy they've unlocked; frames and bubbles open on the trophy road,
// see data/looks.ts). It asks the server for new messages every few seconds while the lobby shows (more often while
// the panel's open), so the lobby's ticker has the latest lines too, and sends what the player types.
import { FAIRIES } from '@/data/characters';
import { BUBBLES, FRAMES } from '@/data/looks';
import type { LookStyle } from '@/data/looks';
import type { Account } from '@/game/account';
import type { Game } from '@/game/game';
import { ApiError, apiCall } from '@/net/api';
import { avatarUrl } from '@/render/avatars';
import type { ChatMessage, PlayerLook } from '@/types';

/** How often new messages are asked for (ms): with the panel open, and with it closed (for the ticker). */
const POLL_OPEN = 2500;
const POLL_CLOSED = 8000;
/** How often to ask anyway while messages arrive by themselves over the live connection (ms). */
const POLL_LIVE = 30_000;
/** The most messages kept and shown. */
const KEEP = 100;

/** What the panel needs from the page. */
interface ChatPanelDeps {
    game: Game;
    account: Account;
    /** Where focus goes back to when the panel closes. */
    canvas: HTMLCanvasElement;
}

/** What the channels still to come say when their tab is picked. */
const SOON: Record<string, string> = {
    lobby: 'Lobby chat is coming for online rooms.',
};

/**
 * The frame and bubble styles, made from their colours in data/looks.ts: a frame is a ring (one that's earned on
 * the trophy road turns, in a gradient of its colours, and glows); a bubble is a gradient in its colour with an
 * edge of its second colour (the later ones glow).
 */
function lookStyles(): string {
    const frames = FRAMES.map(f => {
        const [a, b] = f.colors;
        const ring = f.trophies
            ? `conic-gradient(from var(--spin, 0deg), ${a}, ${b}, ${a}, ${b}, ${a})`
            : `linear-gradient(160deg, ${a}, ${b})`;
        const glow = f.trophies >= 600 ? `box-shadow: 0 0 0.45em ${a};` : '';
        const spin = f.trophies ? 'animation: ava-spin 4s linear infinite;' : '';
        return `.ava.frame-${f.id} { background: ${ring}; ${glow} ${spin} }`;
    });
    const bubbles = BUBBLES.map(bb => {
        const [a, b] = bb.colors;
        const glow = bb.trophies >= 600 ? `box-shadow: 0 0 0.5em ${b}66;` : '';
        return `.bubble.bubble-${bb.id} { background: linear-gradient(135deg, ${a}, ${a}cc 60%, ${b}55); border: 1px solid ${b}; ${glow} }`;
    });
    return [
        '@property --spin { syntax: "<angle>"; inherits: false; initial-value: 0deg; }',
        '@keyframes ava-spin { to { --spin: 360deg; } }',
        ...frames,
        ...bubbles,
    ].join('\n');
}

/** An avatar in a frame, as the page shows it. */
function avatar(fairy: string, frame: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = `ava frame-${frame}`;
    const img = document.createElement('img');
    img.src = avatarUrl(fairy);
    img.alt = '';
    span.append(img);
    return span;
}

/** A message as the page shows it: the avatar in its frame, the name and time, and the bubble. */
function messageItem(name: string, body: string, look: PlayerLook, at: string | null, mine: boolean): HTMLElement {
    const li = document.createElement('li');
    if (mine) li.className = 'mine';
    const main = document.createElement('div');
    main.className = 'msg-main';
    const head = document.createElement('div');
    head.className = 'msg-head';
    const who = document.createElement('b');
    who.textContent = name;
    head.append(who);
    if (at) {
        const when = document.createElement('time');
        when.dateTime = at;
        when.textContent = new Date(at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        head.append(when);
    }
    const bubble = document.createElement('p');
    bubble.className = `bubble bubble-${look.bubble}`;
    bubble.textContent = body;
    main.append(head, bubble);
    li.append(avatar(look.avatar, look.frame), main);
    return li;
}

/**
 * Wire up the chat panel; returns `sync`, which the page calls every frame: it shows or hides the panel as the
 * game's lobby and its `chatOpen` say, and keeps the polling going while the lobby is up.
 */
export function initChatPanel(d: ChatPanelDeps): { sync: () => void } {
    const root = document.getElementById('chat')!;
    const log = root.querySelector<HTMLOListElement>('.chat-log')!;
    const note = root.querySelector<HTMLParagraphElement>('.chat-note')!;
    const form = root.querySelector<HTMLFormElement>('.chat-form')!;
    const input = form.querySelector<HTMLInputElement>('input')!;
    const send = form.querySelector<HTMLButtonElement>('button')!;
    const styleBtn = root.querySelector<HTMLButtonElement>('.chat-style-btn')!;
    const stylePane = root.querySelector<HTMLDivElement>('.chat-style')!;
    const preview = stylePane.querySelector<HTMLDivElement>('.chat-preview')!;
    const css = document.createElement('style');
    css.textContent = lookStyles();
    document.head.append(css);
    let messages: ChatMessage[] = [];
    /** The friend whose private conversation shows (null: World chat), its messages, and the newest one's id. */
    let friend: number | null = null;
    let direct: ChatMessage[] = [];
    let directLast = 0;
    /** Whether the guild's chat shows (in place of World chat), its messages, and the newest one's id. */
    let guild = false;
    let guildMsgs: ChatMessage[] = [];
    let guildLast = 0;
    /** The row of friends to pick from on the Friends tab. */
    const picker = document.createElement('div');
    picker.className = 'chat-friends';
    picker.hidden = true;
    log.before(picker);
    /** Whether each conversation's history has been fetched (a message pushed before then waits for it). */
    let worldLoaded = false,
        guildLoaded = false,
        directLoaded = false;
    let last = 0,
        timer = 0,
        busy = false,
        again = false,
        shown = false,
        polling = false,
        noteTimer = 0;

    /** Say something under the log for a few seconds. */
    const say = (text: string) => {
        note.textContent = text;
        clearTimeout(noteTimer);
        noteTimer = window.setTimeout(() => (note.textContent = ''), 4000);
    };

    /** Show `got` (new messages of the conversation showing) at the foot of the log. */
    const show = (fresh: ChatMessage[]) => {
        const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
        for (const m of fresh) log.append(messageItem(m.name, m.body, m.look, m.at, m.playerId === d.account.id));
        while (log.children.length > KEEP) log.firstElementChild?.remove();
        if (atBottom || fresh.some(m => m.playerId === d.account.id)) log.scrollTop = log.scrollHeight;
    };

    /** Add World chat's messages (and the lobby's ticker), showing them while World chat is open. */
    const add = (got: ChatMessage[]) => {
        const fresh = got.filter(m => m.id > last);
        if (!fresh.length) return;
        last = fresh[fresh.length - 1].id;
        messages = [...messages, ...fresh].slice(-KEEP);
        d.game.chatLines = messages.slice(-4).map(m => ({ name: m.name, body: m.body }));
        if (friend === null && !guild) show(fresh);
    };

    /** Add the guild chat's messages, showing them while it's open. */
    const addGuild = (got: ChatMessage[]) => {
        const fresh = got.filter(m => m.id > guildLast);
        if (!fresh.length) return;
        guildLast = fresh[fresh.length - 1].id;
        guildMsgs = [...guildMsgs, ...fresh].slice(-KEEP);
        if (guild) show(fresh);
    };

    /** Add messages of the private conversation open. */
    const addDirect = (got: ChatMessage[]) => {
        const fresh = got.filter(m => m.id > directLast);
        if (!fresh.length) return;
        directLast = fresh[fresh.length - 1].id;
        direct = [...direct, ...fresh].slice(-KEEP);
        show(fresh);
    };

    /** Fill the log again with the conversation showing (World chat, or the friend's). */
    const refill = () => {
        log.replaceChildren();
        show(guild ? guildMsgs : friend === null ? messages : direct);
        log.scrollTop = log.scrollHeight;
    };

    /** Mark the tab of the conversation showing (World or Friends). */
    const markTab = () => {
        for (const tab of root.querySelectorAll<HTMLButtonElement>('.chat-tab'))
            tab.setAttribute(
                'aria-selected',
                String(tab.dataset.ch === (guild ? 'guild' : friend === null ? 'world' : 'friends')),
            );
    };

    /** The row of friends to message, the one talking lit. */
    const drawPicker = () => {
        const friends = d.account.friends?.friends ?? [];
        picker.replaceChildren(
            ...friends.map(f => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'chat-friend';
                b.setAttribute('aria-pressed', String(f.id === friend));
                const name = document.createElement('small');
                name.textContent = f.name;
                b.append(avatar(f.avatar, 'gold'), name);
                b.addEventListener('click', () => openFriend(f.id));
                return b;
            }),
        );
    };

    /** Open the guild's chat (or say how to get one). */
    const openGuild = () => {
        if (!d.account.guild?.guild) {
            say("Join a guild to chat with it: Guild, under the lobby's Ranking.");
            return;
        }
        guild = true;
        friend = null;
        picker.hidden = true;
        input.placeholder = `Message ${d.account.guild.guild.name}…`;
        markTab();
        showStyle(false);
        refill();
        void poll();
    };

    /** Open the private conversation with a friend (or World chat, for null). */
    const openFriend = (id: number | null) => {
        guild = false;
        if (id !== friend) {
            friend = id;
            direct = [];
            directLast = 0;
            directLoaded = false;
        }
        picker.hidden = id === null;
        const f = d.account.friends?.friends.find(x => x.id === id);
        input.placeholder =
            id === null ? 'Say something to everyone…' : f ? `Message ${f.name}…` : 'Message your friend…';
        markTab();
        drawPicker();
        showStyle(false);
        refill();
        void poll();
    };

    /** Ask the server for World chat's messages newer than the last one here. */
    const poll = async () => {
        const base = d.account.apiBase;
        if (!base) return;
        if (busy) {
            again = true;
            return;
        }
        busy = true;
        try {
            add(await apiCall<ChatMessage[]>('GET', `/chat/world?after=${last}&limit=50`));
            worldLoaded = true;
            const token = d.account.token;
            if (guild && token)
                addGuild(
                    await apiCall<ChatMessage[]>('GET', `/me/guild/chat?after=${guildLast}&limit=50`, undefined, token),
                );
            if (guild && token) guildLoaded = true;
            if (friend !== null && token) {
                const who = friend;
                const got = await apiCall<ChatMessage[]>(
                    'GET',
                    `/me/direct/${who}?after=${directLast}&limit=50`,
                    undefined,
                    token,
                );
                if (who === friend) {
                    addDirect(got);
                    directLoaded = true;
                }
            }
        } catch {
            /* try again next time */
        } finally {
            busy = false;
            if (again) {
                again = false;
                void poll();
            }
        }
    };
    // New messages come over the live connection the moment they're sent: shown at once once that conversation's
    // history is here (until then the next fetch brings them with it).
    d.account.onChat = (channel, message) => {
        if (channel === 'world' && worldLoaded) add([message]);
        else if (channel === 'guild' && guildLoaded) addGuild([message]);
    };
    d.account.onDirect = (from, message) => {
        if (from !== friend) return;
        if (message && directLoaded) addDirect([message]);
        else void poll();
    };

    /**
     * Keep asking while the lobby shows, in case a message was missed: every POLL_LIVE while the live connection
     * brings them, else every POLL_OPEN with the panel open and POLL_CLOSED without.
     */
    const schedule = () => {
        clearTimeout(timer);
        if (!polling) return;
        timer = window.setTimeout(
            async () => {
                await poll();
                schedule();
            },
            d.account.live ? POLL_LIVE : shown ? POLL_OPEN : POLL_CLOSED,
        );
    };

    /** Fill the Style picker: a preview of the player's own message, then the avatars, frames and bubbles. */
    const drawStyle = () => {
        const look = d.account.look;
        preview.replaceChildren(...messageItem(d.account.name, 'Hello, meadow!', look, null, false).childNodes);
        const best = d.game.bestTrophies;
        /** A choice button: its picture, its name (or what it needs), and whether it's open and worn. */
        const pick = (picture: HTMLElement, label: string, open: boolean, worn: boolean, wear: () => void) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'pick';
            b.disabled = !open;
            b.setAttribute('aria-pressed', String(worn));
            const small = document.createElement('small');
            small.textContent = label;
            b.append(picture, small);
            b.addEventListener('click', wear);
            return b;
        };
        /** Wear a changed look: shown at once, then the server's word (which can turn it down). */
        const wear = async (change: Partial<PlayerLook>) => {
            const why = await d.account.saveLook({ ...d.account.look, ...change });
            if (why) say(why);
            drawStyle();
        };
        /** What a style says under it: its name, or the trophies it needs. */
        const label = (st: LookStyle) => (best >= st.trophies ? st.name : `${st.trophies} trophies`);
        const panes = stylePane.querySelectorAll<HTMLDivElement>('.chat-picks');
        panes[0].replaceChildren(
            ...FAIRIES.map(f => {
                const open = d.game.isUnlocked(f);
                return pick(
                    avatar(f.id, look.frame),
                    open ? f.name : 'Locked',
                    open,
                    look.avatar === f.id,
                    () => void wear({ avatar: f.id }),
                );
            }),
        );
        panes[1].replaceChildren(
            ...FRAMES.map(f =>
                pick(
                    avatar(look.avatar, f.id),
                    label(f),
                    best >= f.trophies,
                    look.frame === f.id,
                    () => void wear({ frame: f.id }),
                ),
            ),
        );
        panes[2].replaceChildren(
            ...BUBBLES.map(bb => {
                const bubble = document.createElement('p');
                bubble.className = `bubble bubble-${bb.id}`;
                bubble.textContent = 'Hi!';
                return pick(
                    bubble,
                    label(bb),
                    best >= bb.trophies,
                    look.bubble === bb.id,
                    () => void wear({ bubble: bb.id }),
                );
            }),
        );
    };

    /** Show the Style picker in place of the log, or the log again. */
    const showStyle = (on: boolean) => {
        styleBtn.setAttribute('aria-pressed', String(on));
        stylePane.hidden = !on;
        log.hidden = on;
        if (on) drawStyle();
    };

    /** A pending slide-out hide, if any. */
    let closeTimer = 0;
    /** Finish hiding once the slide-out ends (the timeout covers a missed event). */
    const finishClose = (e?: AnimationEvent) => {
        if (e && e.target !== root) return;
        root.removeEventListener('animationend', finishClose);
        clearTimeout(closeTimer);
        if (root.classList.contains('closing')) root.hidden = true;
        root.classList.remove('closing');
    };
    /** Stop a slide-out in progress (for when the panel reopens mid-close). */
    const cancelClose = () => {
        root.removeEventListener('animationend', finishClose);
        clearTimeout(closeTimer);
        root.classList.remove('closing');
    };
    /** Hide the panel, sliding it back out first (at once for reduced motion). */
    const requestClose = () => {
        if (root.hidden || root.classList.contains('closing')) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            root.hidden = true;
            return;
        }
        root.classList.add('closing');
        root.addEventListener('animationend', finishClose);
        clearTimeout(closeTimer);
        closeTimer = window.setTimeout(finishClose, 350);
    };

    /** Send what the player typed. */
    const submit = async (e: SubmitEvent) => {
        e.preventDefault();
        const text = input.value.trim();
        const base = d.account.apiBase,
            token = d.account.token;
        if (!text) return;
        if (!base || !token) {
            say('Chat needs the game server.');
            return;
        }
        showStyle(false);
        send.disabled = true;
        try {
            const to = friend,
                inGuild = guild;
            const m = await apiCall<ChatMessage>(
                'POST',
                inGuild ? '/me/guild/chat' : to === null ? '/chat/world' : `/me/direct/${to}`,
                { body: text },
                token,
            );
            input.value = '';
            await poll();
            if (inGuild) addGuild([m]);
            else if (to === null) add([m]);
            else if (to === friend) addDirect([m]);
        } catch (err) {
            say(err instanceof ApiError ? err.message : "Couldn't reach the game server.");
        } finally {
            send.disabled = false;
            input.focus();
        }
    };
    form.addEventListener('submit', e => void submit(e));

    for (const tab of root.querySelectorAll<HTMLButtonElement>('.chat-tab')) {
        tab.addEventListener('click', () => {
            const ch = tab.dataset.ch ?? '';
            const soon = SOON[ch];
            if (soon) say(soon);
            else if (ch === 'guild') openGuild();
            else if (ch === 'friends') {
                const friends = d.account.friends?.friends ?? [];
                if (!friends.length) say('Add friends on the Friends board to message them.');
                else openFriend(friend ?? friends[0].id);
            } else openFriend(null);
        });
    }
    styleBtn.addEventListener('click', () => showStyle(!!stylePane.hidden));
    root.querySelector('.chat-close')!.addEventListener('click', () => d.game.setChatOpen(false));
    // Esc in the panel closes the picker, then the panel; other keys stay with the panel (the game ignores them).
    root.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        if (!stylePane.hidden) showStyle(false);
        else d.game.setChatOpen(false);
    });

    return {
        sync() {
            // A friend's chat button: straight to their conversation.
            if (d.game.chatGuild) {
                d.game.chatGuild = false;
                openGuild();
            }
            if (d.game.chatDirect !== null) {
                const id = d.game.chatDirect;
                d.game.chatDirect = null;
                openFriend(id);
            }
            const inLobby = d.game.phaseName === 'modes';
            const open = inLobby && d.game.chatOpen;
            if (inLobby !== polling) {
                polling = inLobby;
                if (polling) void poll();
                schedule();
            }
            if (open === shown) return;
            shown = open;
            if (open) {
                cancelClose();
                root.hidden = false;
                const can = !!d.account.apiBase;
                input.disabled = send.disabled = !can;
                const f = d.account.friends?.friends.find(x => x.id === friend);
                input.placeholder = !can
                    ? 'Chat needs the game server'
                    : guild
                      ? `Message ${d.account.guild?.guild?.name ?? 'your guild'}…`
                      : friend === null
                        ? 'Say something to everyone…'
                        : `Message ${f?.name ?? 'your friend'}…`;
                if (friend !== null) drawPicker();
                showStyle(false);
                log.scrollTop = log.scrollHeight;
                void poll();
                // Straight into typing on a keyboard; a phone waits for a tap, so its keyboard doesn't jump up.
                if (!matchMedia('(pointer: coarse)').matches) input.focus();
            } else {
                requestClose();
                d.canvas.focus();
            }
            schedule();
        },
    };
}
