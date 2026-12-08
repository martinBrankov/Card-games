/**
 * „Балони“ (pop the balloons, for small children) as pure functions: what each level asks for, which
 * balloon comes next (from a seed), whether a tapped balloon is the right one, the stars of a round.
 */

export const COLORS = ['red', 'yellow', 'green', 'blue', 'purple', 'orange'] as const;
export type Color = (typeof COLORS)[number];

/** any = every balloon counts; color = only the shown colour; numbers = 1, 2, 3… in order. */
export type Mode = 'any' | 'color' | 'numbers';

export interface LevelRules {
    mode: Mode;
    /** Balloons to pop for a round (numbers: 1 … goal). */
    goal: number;
    /** Rising speed, px/s (from … to). */
    speed: [number, number];
    /** At most this many in the sky at once. */
    max: number;
}

export const LEVELS: Record<string, LevelRules> = {
    easy: { mode: 'any', goal: 10, speed: [48, 66], max: 5 },
    medium: { mode: 'color', goal: 8, speed: [55, 78], max: 6 },
    hard: { mode: 'numbers', goal: 5, speed: [42, 62], max: 5 },
};

/** How often (0…1) a new balloon in „colour“ is the wanted colour, and in „numbers“ the next number. */
export const WANTED_SHARE = 0.45;

/** A balloon in the sky. */
export interface Balloon {
    id: number;
    kind: Color;
    label?: string;
    /** Where it starts across (0…1) and how fast it rises. */
    x: number;
    speed: number;
}

/** A seeded random 0…1 and the next seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const next = (Math.max(1, Math.floor(seed)) * 16807) % 2147483647;
    return { value: next / 2147483647, seed: next };
}

/** Several random numbers 0…1 from a seed. */
export function randoms(seed: number, n: number): { values: number[]; seed: number } {
    const values: number[] = [];
    let s = seed;
    for (let i = 0; i < n; i++) {
        const r = nextRandom(s);
        values.push(r.value);
        s = r.seed;
    }
    return { values, seed: s };
}

/** A colour for the next round, never the same as the last. */
export function pickTarget(last: Color | null, random: number): Color {
    const choices = COLORS.filter((c) => c !== last);
    return choices[Math.min(choices.length - 1, Math.floor(random * choices.length))];
}

/** Is this balloon the one to pop now? */
export function wanted(mode: Mode, balloon: Pick<Balloon, 'kind' | 'label'>, target: Color | null, next: number): boolean {
    if (mode === 'any') return true;
    if (mode === 'color') return balloon.kind === target;
    return balloon.label === String(next);
}

/** Stars for a round: no wrong taps → 3, one or two → 2, more → 1. */
export function starsFor(mistakes: number): number {
    return mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1;
}
