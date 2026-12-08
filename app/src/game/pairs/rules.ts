/**
 * „Двойки“ (memory for small children) as pure functions: a deal of face-down cards, two of each
 * picture, mixed by a seed; the stars a finished table earns. Cards are places in reading order.
 */

/** The table per level: columns × rows (always an even number of cards). */
export const LAYOUTS: Record<string, { cols: number; rows: number }> = {
    easy: { cols: 3, rows: 2 },
    medium: { cols: 3, rows: 4 },
    hard: { cols: 4, rows: 4 },
};

/** How many different pictures there are (animals). */
export const FACES = 8;

/** A seeded random 0…1 and the next seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const next = (Math.max(1, Math.floor(seed)) * 16807) % 2147483647;
    return { value: next / 2147483647, seed: next };
}

/** Mixes a list with the seed (Fisher–Yates). */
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

/** A deal: `cols × rows / 2` different pictures, each twice, mixed. */
export function deal(cols: number, rows: number, seed: number): { faces: number[]; seed: number } {
    const pairs = (cols * rows) / 2;
    const chosen = mix(Array.from({ length: FACES }, (_, i) => i), seed);
    const picked = chosen.items.slice(0, pairs);
    const mixed = mix([...picked, ...picked], chosen.seed);
    return { faces: mixed.items, seed: mixed.seed };
}

/** Stars for finding `pairs` pairs in `tries` turns (two cards = one turn): every child gets at least one. */
export function starsFor(tries: number, pairs: number): number {
    if (tries <= Math.ceil(pairs * 1.5)) return 3;
    if (tries <= pairs * 2 + 1) return 2;
    return 1;
}
