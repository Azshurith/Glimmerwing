import knightPortrait from '@/../assets/knight-portrait.jpg';
import witchPortrait from '@/../assets/witch-portrait.jpg';
import { loadImage } from '@/core/images';
import type { CatalogFairy, CatalogResponse, Fairy, FairyStats } from '@/types';
import { KNIGHT, WITCH } from './sprite-sets';

export const FAIRIES: Fairy[] = [
    {
        id: 'pip',
        name: 'Stella',
        blurb: 'Even-tempered all-rounder',
        color: '#ffd86b',
        accent: '#f6a04d',
        wing: 'round',
        speed: 1,
        burst: 1,
        charge: 1,
        hitbox: 1,
        feverTime: 1,
        counterBoost: 0,
        guardian: { name: 'Hearthbloom', color: '#ffc85c', pattern: 'aimed', patterns: ['aimed', 'ring', 'rain'] },
        extra: { name: 'Hearthsparks', count: 3, flight: 'lateral', look: 'spark' },
        chargeStyle: 'orb',
        chargeName: 'Sunorb',
        bomb: { name: 'Sunflare', color: '#ffe08a', shape: 'petal', style: 'dash', time: 0.8, invuln: 2 },
        sprite: WITCH,
        portrait: { img: loadImage(witchPortrait), panel: [178, 20, 425, 467], face: [390, 205, 125] },
        unlock: null,
    },
    {
        id: 'bramble',
        name: 'Bramblewick',
        blurb: 'Slow, but her bursts are huge',
        color: '#9be36b',
        accent: '#5a8f3a',
        wing: 'leaf',
        speed: 0.85,
        burst: 1.3,
        charge: 1.1,
        hitbox: 1.1,
        feverTime: 1,
        counterBoost: 0,
        guardian: { name: 'Old Mossjaw', color: '#8fd16a', pattern: 'ring', patterns: ['ring', 'rain', 'aimed'] },
        extra: { name: 'Burrs', count: 2, flight: 'bounce', look: 'burr' },
        chargeStyle: 'thorn',
        chargeName: 'Thornburst',
        bomb: { name: 'Thornquake', color: '#a8e77f', shape: 'leaf', style: 'blast', time: 0.5, invuln: 2.4 },
        unlock: null,
    },
    {
        id: 'wisp',
        name: 'Wisp',
        blurb: 'Quick and tiny, small bursts',
        color: '#8fe9ff',
        accent: '#e8fbff',
        wing: 'pointed',
        speed: 1.2,
        burst: 0.85,
        charge: 1,
        hitbox: 0.7,
        feverTime: 1,
        counterBoost: 0,
        guardian: { name: 'Glint', color: '#9be8ff', pattern: 'rapid', patterns: ['rapid', 'aimed', 'sweep'] },
        extra: { name: 'Glimmers', count: 4, flight: 'slant', look: 'glimmer' },
        chargeStyle: 'needles',
        chargeName: 'Frost needles',
        bomb: { name: 'Frost gale', color: '#c8f4ff', shape: 'shard', style: 'vortex', time: 0.9, invuln: 2 },
        unlock: null,
    },
    {
        id: 'clove',
        name: 'Clove',
        blurb: 'Charges her torpedo twice as fast',
        color: '#ff9db8',
        accent: '#c4527a',
        wing: 'long',
        speed: 1,
        burst: 1,
        charge: 0.5,
        hitbox: 1,
        feverTime: 1,
        counterBoost: 0,
        guardian: { name: 'Petalfall', color: '#ff9db8', pattern: 'rain', patterns: ['rain', 'spiral', 'ring'] },
        extra: { name: 'Petal darts', count: 3, flight: 'homing', look: 'dart' },
        chargeStyle: 'twin',
        chargeName: 'Twin darts',
        bomb: { name: 'Petal storm', color: '#ffd1e6', shape: 'heart', style: 'fan', time: 0.55, invuln: 2.8 },
        unlock: { hint: 'Win any match', met: p => p.wins >= 1 },
    },
    {
        id: 'sorrel',
        name: 'Sorrel',
        blurb: 'Stars she bats back hit far harder',
        color: '#ff8a5b',
        accent: '#ffd0a8',
        wing: 'crescent',
        speed: 1.05,
        burst: 0.95,
        charge: 1,
        hitbox: 1,
        feverTime: 1,
        counterBoost: 1,
        guardian: { name: 'Emberwheel', color: '#ff8a5b', pattern: 'spiral', patterns: ['spiral', 'rapid', 'ring'] },
        extra: { name: 'Cinders', count: 3, flight: 'zig', look: 'cinder' },
        chargeStyle: 'flare',
        chargeName: 'Ember fan',
        bomb: { name: 'Ember lance', color: '#ffb38a', shape: 'ember', style: 'beam', time: 0.8, invuln: 2 },
        unlock: { hint: 'Make a 10-chain', met: p => p.bestChain >= 10 },
    },
    {
        id: 'umbra',
        name: 'Umbra',
        blurb: 'Her Fevers last half again as long',
        color: '#c9a2ff',
        accent: '#5b3c8f',
        wing: 'moth',
        speed: 0.95,
        burst: 1,
        charge: 1,
        hitbox: 1,
        feverTime: 1.5,
        counterBoost: 0,
        guardian: { name: 'Duskmother', color: '#b88cff', pattern: 'sweep', patterns: ['sweep', 'spiral', 'aimed'] },
        extra: { name: 'Dusk moths', count: 2, flight: 'bat', look: 'moth' },
        chargeStyle: 'crescent',
        chargeName: 'Dusk crescent',
        bomb: { name: 'Duskfall', color: '#d9c2ff', shape: 'moon', style: 'hole', time: 1, invuln: 2.2 },
        unlock: { hint: 'Beat the CPU without dropping a round', met: p => p.flawless >= 1 },
    },
    {
        id: 'aster',
        name: 'Aster',
        blurb: 'A knight: faster, with harder bursts',
        color: '#ffd23f',
        accent: '#d8323c',
        wing: 'pointed',
        speed: 1.08,
        burst: 1.12,
        charge: 0.9,
        hitbox: 1,
        feverTime: 1,
        counterBoost: 0,
        guardian: { name: 'Starwarden', color: '#ffe27a', pattern: 'aimed', patterns: ['aimed', 'sweep', 'rapid'] },
        extra: { name: 'Star blades', count: 3, flight: 'slant', look: 'glimmer' },
        chargeStyle: 'needles',
        chargeName: 'Star thrust',
        bomb: { name: 'Starblade', color: '#fff0a8', shape: 'shard', style: 'beam', time: 0.8, invuln: 2.2 },
        sprite: KNIGHT,
        portrait: { img: loadImage(knightPortrait), panel: [190, 20, 425, 467], face: [395, 200, 105] },
        skillText: {
            shot: 'A fan of star-bright sword thrusts',
            bomb: 'Sweeps a blade of light over everything above him',
        },
        unlock: { hint: 'Reach 600 trophies', met: p => p.bestTrophies >= 600 },
    },
];

/** Look up a fairy by id, falling back to the first fairy for unknown ids (e.g. from an older online build). */
export const fairyById = (id: string): Fairy => FAIRIES.find(f => f.id === id) ?? FAIRIES[0];

/** A fairy's stats: the numbers her meadow reads. */
export function statsOf(f: Fairy): FairyStats {
    return {
        speed: f.speed,
        burst: f.burst,
        charge: f.charge,
        hitbox: f.hitbox,
        feverTime: f.feverTime,
        counterBoost: f.counterBoost,
    };
}

/** Each fairy's stats as the game has them (before the database's), for replays recorded before stats could change. */
const BUNDLED = new Map(FAIRIES.map(f => [f.id, statsOf(f)]));

/** The game's own stats for fairy `id`. */
export const bundledStats = (id: string): FairyStats => BUNDLED.get(id) ?? statsOf(fairyById(id));

/** Fairy `f` flying with `stats` (a copy: the roster keeps its own). */
export const withStats = (f: Fairy, stats: FairyStats): Fairy => ({ ...f, ...stats });

/** Whether two sets of stats are the same. */
export const sameStats = (a: FairyStats, b: FairyStats): boolean =>
    a.speed === b.speed &&
    a.burst === b.burst &&
    a.charge === b.charge &&
    a.hitbox === b.hitbox &&
    a.feverTime === b.feverTime &&
    a.counterBoost === b.counterBoost;

/** Stats from the database, each a sane number (a multiplier between 0.2 and 5; the boost a whole 0 to 5), or null. */
export function cleanStats(s: unknown): FairyStats | null {
    const v = s as Partial<Record<keyof FairyStats, unknown>> | null;
    if (!v || typeof v !== 'object') return null;
    /** A multiplier, or NaN if it isn't one. */
    const k = (x: unknown) => (typeof x === 'number' && x >= 0.2 && x <= 5 ? x : NaN);
    const out: FairyStats = {
        speed: k(v.speed),
        burst: k(v.burst),
        charge: k(v.charge),
        hitbox: k(v.hitbox),
        feverTime: k(v.feverTime),
        counterBoost:
            Number.isInteger(v.counterBoost) && Number(v.counterBoost) >= 0 && Number(v.counterBoost) <= 5
                ? Number(v.counterBoost)
                : NaN,
    };
    return Object.values(out).every(Number.isFinite) ? out : null;
}

/** The stats a match plays with for fairy `id`: the database's when it said, the game's own otherwise. */
export function catalogStats(c: CatalogResponse | null | undefined, id: string): FairyStats {
    return cleanStats(c?.fairies?.[id]?.stats) ?? bundledStats(id);
}

/** Fairy `f` as the database describes her: her names, her words and her stats. */
export function useCatalogFairy(f: Fairy, c: CatalogFairy): void {
    if (c.name) f.name = c.name;
    if (c.blurb) f.blurb = c.blurb;
    if (c.chargeName) f.chargeName = c.chargeName;
    if (c.bombName) f.bomb = { ...f.bomb, name: c.bombName };
    if (c.guardianName) f.guardian = { ...f.guardian, name: c.guardianName };
    if (c.extraName) f.extra = { ...f.extra, name: c.extraName };
    f.skillText = { shot: c.shotText || undefined, bomb: c.bombText || undefined };
    Object.assign(f, cleanStats(c.stats) ?? {});
}
