/**
 * Rules of „Дартс“: the board (20 sectors in their usual order, the treble and double rings, the outer bull 25 and
 * the bull 50), what a dart scores where it lands, the countdown from 301 / 501 (a visit = three darts; going
 * below zero – or to 1, or to zero not on a double when the level wants a double – is a bust: the visit counts
 * nothing) and the checkout a player could aim for. Board units: the double ring's outer edge is 1, y down.
 */

export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
/** Ring edges (radius, board units). */
export const RINGS = { bull: 0.037, outerBull: 0.094, trebleIn: 0.582, trebleOut: 0.629, doubleIn: 0.953, doubleOut: 1 };
export const DARTS_PER_VISIT = 3;

export interface Level {
    start: number;
    /** The last dart must be a double (or the bull). */
    doubleOut: boolean;
    /** How much the aim shakes (px on a 150 px board) and how far a dart strays from it. */
    wobble: number;
    scatter: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { start: 301, doubleOut: false, wobble: 10, scatter: 6 },
    medium: { start: 301, doubleOut: true, wobble: 16, scatter: 9 },
    hard: { start: 501, doubleOut: true, wobble: 22, scatter: 12 },
};

export interface Hit {
    /** The number hit (25 = bull, 0 = off the board). */
    value: number;
    /** 1 single, 2 double, 3 treble (the bull 50 counts as a double of 25). */
    times: number;
    points: number;
    /** As written: 20, D20, T20, 25, BULL, 0. */
    label: string;
}

export function labelOf(value: number, times: number): string {
    if (value === 0) return '0';
    if (value === 25) return times === 2 ? 'BULL' : '25';
    return times === 3 ? `T${value}` : times === 2 ? `D${value}` : String(value);
}

/** The sector at a point (by its angle, 20 at the top, going clockwise). */
export function sectorAt(x: number, y: number): number {
    const deg = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    return SECTORS[Math.floor((deg + 9) / 18) % 20];
}

/** What a dart landing at (x, y) scores. */
export function scoreAt(x: number, y: number): Hit {
    const r = Math.hypot(x, y);
    const make = (value: number, times: number): Hit => ({ value, times, points: value * times, label: labelOf(value, times) });
    if (r > RINGS.doubleOut) return make(0, 1);
    if (r <= RINGS.bull) return make(25, 2);
    if (r <= RINGS.outerBull) return make(25, 1);
    const value = sectorAt(x, y);
    if (r >= RINGS.doubleIn) return make(value, 2);
    if (r >= RINGS.trebleIn && r <= RINGS.trebleOut) return make(value, 3);
    return make(value, 1);
}

/** The middle of a target (for aiming bots and hints): a sector's treble / double / single, or the bull. */
export function targetOf(label: string): { x: number; y: number } {
    if (label === 'BULL' || label === '25') return { x: 0, y: label === 'BULL' ? 0 : -(RINGS.bull + RINGS.outerBull) / 2 };
    const times = label[0] === 'T' ? 3 : label[0] === 'D' ? 2 : 1;
    const value = Number(times === 1 ? label : label.slice(1));
    const k = SECTORS.indexOf(value);
    const angle = (k * 18 * Math.PI) / 180;
    const r = times === 3 ? (RINGS.trebleIn + RINGS.trebleOut) / 2 : times === 2 ? (RINGS.doubleIn + RINGS.doubleOut) / 2 : (RINGS.outerBull + RINGS.trebleIn) / 2;
    return { x: Math.sin(angle) * r, y: -Math.cos(angle) * r };
}

/** A dart thrown at `remaining`: the score after it, or a bust. */
export function apply(remaining: number, hit: Hit, doubleOut: boolean): { remaining: number; bust: boolean; finished: boolean } {
    const left = remaining - hit.points;
    if (left < 0 || (doubleOut && left === 1)) return { remaining, bust: true, finished: false };
    if (left === 0) {
        if (doubleOut && hit.times !== 2) return { remaining, bust: true, finished: false };
        return { remaining: 0, bust: false, finished: true };
    }
    return { remaining: left, bust: false, finished: false };
}

const ALL: Hit[] = (() => {
    const list: Hit[] = [];
    for (let v = 20; v >= 1; v--) for (const t of [3, 2, 1]) list.push({ value: v, times: t, points: v * t, label: labelOf(v, t) });
    list.push({ value: 25, times: 2, points: 50, label: 'BULL' }, { value: 25, times: 1, points: 25, label: '25' });
    return list.sort((a, b) => b.points - a.points || b.times - a.times);
})();

/**
 * A way to finish `remaining` with at most `darts` darts (the last a double when `doubleOut`), fewest darts first,
 * big scores first – or null.
 */
export function checkout(remaining: number, darts: number, doubleOut: boolean): string[] | null {
    const finals = ALL.filter((h) => !doubleOut || h.times === 2);
    for (let n = 1; n <= darts; n++) {
        const found = search(remaining, n, finals);
        if (found) return found;
    }
    return null;
}

function search(remaining: number, n: number, finals: Hit[]): string[] | null {
    if (n === 1) {
        const last = finals.find((h) => h.points === remaining);
        return last ? [last.label] : null;
    }
    for (const h of ALL) {
        if (h.points >= remaining) continue;
        const rest = search(remaining - h.points, n - 1, finals);
        if (rest) return [h.label, ...rest];
    }
    return null;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
