/**
 * „Форми“ (a shape sorter for small children) as pure functions: which shapes a board has, where its
 * holes are, the order of the pieces in the tray (all from a seed), whether a piece fits a hole.
 */

export const KINDS = ['circle', 'square', 'triangle', 'star', 'heart', 'hexagon'] as const;
export type Kind = (typeof KINDS)[number];

/** Per level: how many shapes, and whether the holes show their colour (a hint). */
export const LEVELS: Record<string, { count: number; hint: boolean }> = {
    easy: { count: 3, hint: true },
    medium: { count: 4, hint: false },
    hard: { count: 6, hint: false },
};

/** Where the holes go (0…1 of the board), by how many there are. */
const SPOTS: Record<number, { x: number; y: number }[]> = {
    3: [{ x: 1 / 6, y: 0.5 }, { x: 0.5, y: 0.5 }, { x: 5 / 6, y: 0.5 }],
    4: [{ x: 0.3, y: 0.28 }, { x: 0.7, y: 0.28 }, { x: 0.3, y: 0.72 }, { x: 0.7, y: 0.72 }],
    6: [{ x: 1 / 6, y: 0.28 }, { x: 0.5, y: 0.28 }, { x: 5 / 6, y: 0.28 }, { x: 1 / 6, y: 0.72 }, { x: 0.5, y: 0.72 }, { x: 5 / 6, y: 0.72 }],
};

export interface Slot {
    id: number;
    kind: Kind;
    x: number;
    y: number;
}

export interface Piece {
    id: number;
    kind: Kind;
}

/** A seeded random 0…1 and the next seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const next = (Math.max(1, Math.floor(seed)) * 16807) % 2147483647;
    return { value: next / 2147483647, seed: next };
}

export function mix<T>(items: readonly T[], seed: number): { items: T[]; seed: number } {
    const out = [...items];
    let s = seed;
    for (let i = out.length - 1; i > 0; i--) {
        const r = nextRandom(s);
        s = r.seed;
        const j = Math.floor(r.value * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return { items: out, seed: s };
}

/** A board of `count` different shapes: holes in mixed places, the same shapes mixed again in the tray. */
export function makeRound(count: number, seed: number): { slots: Slot[]; pieces: Piece[]; seed: number } {
    const kinds = mix(KINDS, seed);
    const chosen = kinds.items.slice(0, count);
    const spots = SPOTS[count] ?? SPOTS[6].slice(0, count);
    const placed = mix(spots, kinds.seed);
    const slots = chosen.map((kind, i) => ({ id: i + 1, kind, x: placed.items[i].x, y: placed.items[i].y }));
    const tray = mix(chosen, placed.seed);
    const pieces = tray.items.map((kind, i) => ({ id: i + 1, kind }));
    return { slots, pieces, seed: tray.seed };
}

/** Stars for a board: none wrong → 3, one or two → 2, more → 1. */
export function starsFor(mistakes: number): number {
    return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}
