// What the verifier's worker thread is sent.
import type { CatalogResponse, Progress } from '@/types';

/** One game to check. */
export interface VerifyJob {
    id: number;
    replay: unknown;
    progress: Progress | null;
    off: CatalogResponse;
}
