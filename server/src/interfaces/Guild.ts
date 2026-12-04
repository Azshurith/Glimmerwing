// Guilds as the GuildsStore works with them.
import type { GuildSummary } from '@/types';

/** A guild with its private parts (its notice) kept beside the summary. */
export type GuildFull = GuildSummary & { notice: string };

/** A member or applicant as a guild's lists show them, with when they were last seen. */
export interface GuildPerson {
    id: number;
    name: string;
    avatar: string;
    level: number;
    trophies: number;
    seen: string;
}
