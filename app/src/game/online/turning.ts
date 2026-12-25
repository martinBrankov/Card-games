/**
 * Turning a table: the same game seen from another seat. The games are written for „the player“ (seat 0) against
 * the others, so a table is turned by renaming – `player` ↔ `bot`, `south` → `east` …, boards of 1 and 2 swapped.
 */
export interface TurnSpec {
    /** How many seats go round. */
    seats: number;
    /**
     * Words that name a seat or a side, in playing order: used as keys and as values. Two words for four seats are
     * the two teams (`us` / `them`).
     */
    words?: readonly (readonly string[])[];
    /** Keys whose arrays have one entry per seat. */
    arrays?: readonly string[];
    /** Keys that hold a seat's number (or an array of them). */
    numbers?: readonly string[];
    /** Keys that hold 1 (the player) or 2 (the opponent), or boards of them. */
    marks?: readonly string[];
    /** Keys with a rule of their own; `walk` turns what is inside. */
    keys?: Readonly<Record<string, (value: any, by: number, walk: (value: any) => any) => any>>;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Makes `turn(value, by)`: `value` as the seat `by` places further on sees it. Returns new objects. */
export function turner(spec: TurnSpec): <T>(value: T, by: number) => T {
    const words = new Map<string, readonly string[]>();
    for (const cycle of spec.words ?? []) for (const word of cycle) words.set(word, cycle);
    const word = (text: string, by: number) => {
        const cycle = words.get(text);
        return cycle ? cycle[mod(cycle.indexOf(text) - by, cycle.length)] : text;
    };
    const arrays = new Set(spec.arrays);
    const numbers = new Set(spec.numbers);
    const marks = new Set(spec.marks);
    const keys = spec.keys ?? {};
    const mark = (value: any): any => (Array.isArray(value) ? value.map(mark) : value === 1 ? 2 : value === 2 ? 1 : value);
    const number = (value: any, by: number): any =>
        Array.isArray(value) ? value.map((v) => number(v, by)) : typeof value === 'number' ? mod(value - by, spec.seats) : value;

    function walk(value: any, by: number, key?: string): any {
        if (key !== undefined) {
            if (Object.hasOwn(keys, key)) return keys[key](value, by, (inner) => walk(inner, by));
            if (arrays.has(key) && Array.isArray(value)) return value.map((_, i) => walk(value[mod(i + by, spec.seats)], by));
            if (numbers.has(key) && typeof value !== 'string') return number(value, by);
            if (marks.has(key)) return by % 2 ? mark(value) : value;
        }
        if (typeof value === 'string') return word(value, by);
        if (Array.isArray(value)) return value.map((v) => walk(v, by));
        if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [word(k, by), walk(v, by, k)]));
        return value;
    }
    return (value, by) => (mod(by, spec.seats) === 0 ? value : walk(value, mod(by, spec.seats)));
}

/** A key's value read from the other end of the board: `n - 1 - i` (for boards of n cells that turn by 180°). */
export const across = (cells: number) => (i: any): any => (Array.isArray(i) ? i.map(across(cells)) : typeof i === 'number' ? cells - 1 - i : i);
