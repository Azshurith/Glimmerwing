import { defineRequest } from '@server/requests/Request';
import type { IRequest } from '@server/requests/Request';
import type { RequestContext } from '@server/requests/RequestContext';
import { HttpError } from '@server/helper/HttpError';
import { resultSent } from '@server/helper/RateLimit';
import { int } from '@server/helper/Validate';
import type { PlayerRef, Store } from '@server/repository/Store';
import type { Services } from '@server/Server';
import type { ResultResponse } from '@/types';

/**
 * A finished VS CPU, 2 Players or Endless game, sent as its replay. The server decides progress: it plays the
 * replay through again (the verifier, the game's own simulation) to work out what it earned, and only then does it
 * count toward trophies, unlocks, the Endless best and the leaderboard. A game with a fairy or on a map that's
 * switched off isn't counted, and one game is never counted twice.
 */
export class SubmitResult implements IRequest {
    /** POST /api/results */
    async onRequest(ctx: RequestContext): Promise<void> {
        const s = ctx.db(),
            p = ctx.me;
        ctx.json(await ctx.services.turns.run(p.id, () => this.count(ctx.services, s, p, ctx.body.replay)), 201);
    }

    /** Check a finished game and count it: the progress it makes, the replay, and the history or leaderboard. */
    private async count(services: Services, s: Store, p: PlayerRef, replay: unknown): Promise<ResultResponse> {
        const r = replay as { rounds?: unknown; at?: unknown; sim?: unknown } | null;
        if (!r || typeof r !== 'object' || !Array.isArray(r.rounds)) throw new HttpError(400, 'Bad replay');
        const { verifier, catalog } = services;
        if (!verifier) throw new HttpError(503, 'The server cannot check games yet (build the game)');
        resultSent(p.id);
        const recorded = int(r.at, 0, 8.64e15);
        if (recorded && (await s.hasReplay(p.id, recorded))) throw new HttpError(409, 'Already counted');
        const saved = await s.getProgress(p.id);
        const v = await verifier.verify(replay, saved?.data ?? null, catalog.off());
        if (!v.ok) throw new HttpError(422, v.error, !!v.stale);
        await s.setProgress(p.id, v.progress);
        const kept = await s.addReplay(p.id, {
            mode: v.outcome.mode,
            map: v.map,
            version: (typeof r.sim === 'string' ? r.sim : '').slice(0, 16),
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
}

defineRequest({ method: 'POST', path: '/results', handler: SubmitResult, body: 'replay' });
