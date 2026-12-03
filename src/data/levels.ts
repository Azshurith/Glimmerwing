// A player's level: it rises with the most trophies they've ever held, quickly at first and then more slowly
// (about Lv. 10 at 160 trophies, Lv. 50 at 4,800 and Lv. 75 at 11,000), and never falls.

/** The level a player with `bestTrophies` (the most they've ever held) is at, from 1. */
export function playerLevel(bestTrophies: number): number {
    return Math.floor(Math.sqrt(Math.max(0, bestTrophies) / 2)) + 1;
}

/** How many trophies (at best) a player must reach for level `level`. */
export function trophiesForLevel(level: number): number {
    return 2 * (level - 1) * (level - 1);
}

/** The stardust a friend's gift is worth, and how many friends a player may have. */
export const GIFT_STARDUST = 10;
export const MAX_FRIENDS = 50;
