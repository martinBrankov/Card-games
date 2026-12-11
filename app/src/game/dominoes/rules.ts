/**
 * „Домино“ (the draw game, double-six) as pure functions: 28 tiles, 7 each, the rest in the boneyard. A tile
 * goes on an end of the line with the same number; who cannot play draws, with an empty boneyard passes.
 */

export const MAX_PIP = 6;
export const HAND = 7;
/** Points to win the match. */
export const TARGET = 100;

export type Side = 'player' | 'bot';
export const otherSide = (side: Side): Side => (side === 'player' ? 'bot' : 'player');

/** A tile of the set: `a` ≤ `b`. */
export interface Tile {
    a: number;
    b: number;
}

/** A tile as it lies in the line: `left` touches the tile before it, `right` the one after. */
export interface Placed {
    id: string;
    left: number;
    right: number;
}

export type End = 'left' | 'right';

export const tileId = (t: Tile) => `${t.a}${t.b}`;
export const tileOf = (id: string): Tile => ({ a: Number(id[0]), b: Number(id[1]) });
export const isDouble = (t: Tile) => t.a === t.b;
export const pips = (t: Tile) => t.a + t.b;
export const handPips = (hand: readonly Tile[]) => hand.reduce((sum, t) => sum + pips(t), 0);

export function fullSet(): Tile[] {
    const set: Tile[] = [];
    for (let a = 0; a <= MAX_PIP; a++) for (let b = a; b <= MAX_PIP; b++) set.push({ a, b });
    return set;
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** The numbers at the two ends of the line, or null for an empty line. */
export function endsOf(line: readonly Placed[]): [number, number] | null {
    return line.length ? [line[0].left, line[line.length - 1].right] : null;
}

/** The ends a tile can go on ([] = none). An empty line takes any tile; equal ends count once. */
export function fits(tile: Tile, line: readonly Placed[]): End[] {
    const ends = endsOf(line);
    if (!ends) return ['right'];
    const has = (n: number) => tile.a === n || tile.b === n;
    const out: End[] = [];
    if (has(ends[0])) out.push('left');
    if (has(ends[1]) && !(out.length && ends[0] === ends[1])) out.push('right');
    return out;
}

/** The line with `tile` laid on `end`, turned so its matching number touches the line. */
export function place(line: readonly Placed[], tile: Tile, end: End): Placed[] {
    const id = tileId(tile);
    const ends = endsOf(line);
    if (!ends) return [{ id, left: tile.a, right: tile.b }];
    if (end === 'left') {
        const n = ends[0];
        return [{ id, left: tile.a === n ? tile.b : tile.a, right: n }, ...line];
    }
    const n = ends[1];
    return [...line, { id, left: n, right: tile.a === n ? tile.b : tile.a }];
}

/** Every legal move of a hand. */
export function legalMoves(hand: readonly Tile[], line: readonly Placed[]): { id: string; end: End }[] {
    return hand.flatMap((t) => fits(t, line).map((end) => ({ id: tileId(t), end })));
}

/** Who leads a round: the holder of the highest double, or else of the heaviest tile. */
export function starter(hands: Record<Side, readonly Tile[]>): Side {
    const rank = (hand: readonly Tile[]) => Math.max(-1, ...hand.map((t) => (isDouble(t) ? 100 + t.a : pips(t) + t.b / 10)));
    return rank(hands.player) >= rank(hands.bot) ? 'player' : 'bot';
}
