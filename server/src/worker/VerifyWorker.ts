// A worker thread that checks finished games with the game's own simulation (src/server/verify.ts). Each
// { id, replay, progress, off } is answered with { id, verdict }.
import { parentPort } from 'node:worker_threads';
import { verifyReplay } from '@/server/verify';
import type { Verdict } from '@/server/verify';
import type { VerifyJob } from '@server/interfaces';

parentPort?.on('message', ({ id, replay, progress, off }: VerifyJob) => {
    let verdict: Verdict;
    try {
        verdict = verifyReplay(replay, progress, off);
    } catch (e) {
        verdict = { ok: false, error: `Check failed: ${(e as Error)?.message ?? String(e)}` };
    }
    parentPort?.postMessage({ id, verdict });
});
