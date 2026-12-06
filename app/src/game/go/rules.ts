/**
 * Го on a 9 × 9 board as pure functions: 0 empty, 1 black (the player, first), 2 white (Георги).
 * A stone takes the other colour's groups left without a free point; a move that leaves its own group
 * without one (suicide) is not allowed, nor one that repeats the position before the other's last
 * move (ko). The score is the area (Tromp–Taylor): stones + empty regions touching only one colour;
 * white gets `KOMI` for moving second. Dead stones must be taken before both pass.
 */

export const SIZE = 9;
export const POINTS = SIZE * SIZE;
export const KOMI = 6.5;
export type Stone = 0 | 1 | 2;
export type Board = Stone[];

export const other = (c: 1 | 2): 1 | 2 => (c === 1 ? 2 : 1);

/** The neighbours of every point. */
export const NEIGHBOURS: readonly number[][] = Array.from({ length: POINTS }, (_, p) => {
    const r = Math.floor(p / SIZE);
    const c = p % SIZE;
    const out: number[] = [];
    if (r > 0) out.push(p - SIZE);
    if (r < SIZE - 1) out.push(p + SIZE);
    if (c > 0) out.push(p - 1);
    if (c < SIZE - 1) out.push(p + 1);
    return out;
});

export const emptyBoard = (): Board => new Array<Stone>(POINTS).fill(0);

/** The group of the stone at `p` and whether it has a free point. */
export function group(board: readonly Stone[], p: number): { stones: number[]; free: boolean } {
    const color = board[p];
    const stones = [p];
    const seen = new Set([p]);
    let free = false;
    for (let i = 0; i < stones.length; i++) {
        for (const n of NEIGHBOURS[stones[i]]) {
            if (board[n] === 0) free = true;
            else if (board[n] === color && !seen.has(n)) {
                seen.add(n);
                stones.push(n);
            }
        }
    }
    return { stones, free };
}

/** The board after `color` plays at `p` and the stones taken, or null when the move is not allowed. */
export function play(board: readonly Stone[], p: number, color: 1 | 2, ko: readonly Stone[] | null = null): { board: Board; captured: number[] } | null {
    if (board[p] !== 0) return null;
    const next = [...board] as Board;
    next[p] = color;
    const captured: number[] = [];
    for (const n of NEIGHBOURS[p]) {
        if (next[n] !== other(color)) continue;
        const g = group(next, n);
        if (!g.free) for (const s of g.stones) if (next[s]) {
            next[s] = 0;
            captured.push(s);
        }
    }
    if (!group(next, p).free) return null; // suicide
    if (ko && same(next, ko)) return null;
    return { board: next, captured };
}

function same(a: readonly Stone[], b: readonly Stone[]): boolean {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}

/** An empty point surrounded by one colour only (filling it would spoil an eye). */
export function isEye(board: readonly Stone[], p: number, color: 1 | 2): boolean {
    if (board[p] !== 0 || !NEIGHBOURS[p].every((n) => board[n] === color)) return false;
    // a false eye: too many diagonals of the other colour
    const r = Math.floor(p / SIZE);
    const c = p % SIZE;
    let bad = 0;
    let diagonals = 0;
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr < 0 || rr >= SIZE || cc < 0 || cc >= SIZE) continue;
        diagonals++;
        if (board[rr * SIZE + cc] === other(color)) bad++;
    }
    return diagonals === 4 ? bad < 2 : bad === 0;
}

/** Area score: black, white (without komi) and who owns every point (0 = nobody). */
export function score(board: readonly Stone[]): { black: number; white: number; owner: Stone[] } {
    const owner = [...board] as Stone[];
    const seen = new Set<number>();
    for (let p = 0; p < POINTS; p++) {
        if (board[p] || seen.has(p)) continue;
        const region = [p];
        seen.add(p);
        const touches = new Set<number>();
        for (let i = 0; i < region.length; i++)
            for (const n of NEIGHBOURS[region[i]]) {
                if (board[n]) touches.add(board[n]);
                else if (!seen.has(n)) {
                    seen.add(n);
                    region.push(n);
                }
            }
        const by: Stone = touches.size === 1 ? ([...touches][0] as Stone) : 0;
        for (const q of region) owner[q] = by;
    }
    let black = 0;
    let white = 0;
    for (const o of owner) {
        if (o === 1) black++;
        else if (o === 2) white++;
    }
    return { black, white, owner };
}

/** Every allowed move of `color` that does not fill its own eye. */
export function sensibleMoves(board: readonly Stone[], color: 1 | 2, ko: readonly Stone[] | null): number[] {
    const out: number[] = [];
    for (let p = 0; p < POINTS; p++) if (board[p] === 0 && !isEye(board, p, color) && play(board, p, color, ko)) out.push(p);
    return out;
}
