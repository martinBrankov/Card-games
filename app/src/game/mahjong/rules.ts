/**
 * Mahjong solitaire („Маджонг“) as pure data and functions: a layout of stacked tiles, which tiles are free,
 * which pairs match, and a deal that can always be cleared.
 *
 * Coordinates are in half tiles: a tile at (x, y) covers x … x + 2 and y … y + 2 on its layer `z`, so layouts
 * can shift tiles by half a tile. A tile is **free** when nothing lies on it and its left or right side is open.
 */

/** A place for a tile in a layout. */
export interface Spot {
    x: number;
    y: number;
    z: number;
}

/** A tile on the table: where it is and what is on it. */
export interface Tile extends Spot {
    id: string;
    /** The picture on it: „d5“ (dots), „b3“ (bamboo), „c9“ (characters), „wE“ (wind), „rR“ (dragon), „f2“ (flower), „s4“ (season). */
    face: string;
}

/** The 34 faces with four copies each, then the 8 flowers and seasons (one copy each). */
export const SUITED = ['d', 'b', 'c'].flatMap((suit) => Array.from({ length: 9 }, (_, i) => `${suit}${i + 1}`));
export const HONORS = ['wE', 'wS', 'wW', 'wN', 'rR', 'rG', 'rW'];
export const FLOWERS = ['f1', 'f2', 'f3', 'f4'];
export const SEASONS = ['s1', 's2', 's3', 's4'];
export const FACES = [...SUITED, ...HONORS, ...FLOWERS, ...SEASONS];

/** What has to be equal for two tiles to match: the face, but any flower matches any flower and any season any season. */
export function groupOf(face: string): string {
    return face[0] === 'f' || face[0] === 's' ? face[0] : face;
}

/** The 36 groups: 34 faces + flowers + seasons. */
export const GROUPS = [...SUITED, ...HONORS, 'f', 's'];

export const matches = (a: string, b: string) => groupOf(a) === groupOf(b);

/** A layout layer drawn as text: one character per tile, `X` = a tile; `dx` / `dy` shift it (half tiles). */
export interface LayerPlan {
    rows: string[];
    dx?: number;
    dy?: number;
}

/** Turns layers of text into spots (layer index = z). */
export function spotsOf(layers: LayerPlan[]): Spot[] {
    return layers.flatMap((layer, z) => layer.rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'X' ? [{ x: (layer.dx ?? 0) + c * 2, y: (layer.dy ?? 0) + r * 2, z }] : []))));
}

const overlaps = (a: Spot, b: Spot) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

/** Something lies on this tile (any part of it). */
export function covered(spot: Spot, others: readonly Spot[]): boolean {
    return others.some((o) => o.z === spot.z + 1 && overlaps(o, spot));
}

/** A tile can be taken: not covered, and its left or right side is open. */
export function isFree(spot: Spot, others: readonly Spot[]): boolean {
    if (covered(spot, others)) return false;
    const side = (dx: number) => others.some((o) => o.z === spot.z && o.x === spot.x + dx && Math.abs(o.y - spot.y) < 2);
    return !side(-2) || !side(2);
}

/** The tiles that can be taken now. */
export function freeTiles<T extends Spot>(tiles: readonly T[]): T[] {
    return tiles.filter((t) => isFree(t, tiles));
}

/** Every pair of free tiles that match. */
export function freePairs(tiles: readonly Tile[]): [Tile, Tile][] {
    const free = freeTiles(tiles);
    const pairs: [Tile, Tile][] = [];
    for (let i = 0; i < free.length; i++) for (let j = i + 1; j < free.length; j++) if (matches(free[i].face, free[j].face)) pairs.push([free[i], free[j]]);
    return pairs;
}

/** Two tiles can go: different, both on the table, both free, matching. */
export function canMatch(tiles: readonly Tile[], a: string, b: string): boolean {
    const ta = tiles.find((t) => t.id === a);
    const tb = tiles.find((t) => t.id === b);
    return Boolean(ta && tb && a !== b && matches(ta.face, tb.face) && isFree(ta, tiles) && isFree(tb, tiles));
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Pairs of faces for `count` tiles: groups in random order, two pairs (four tiles) of each, flowers / seasons as different faces. */
export function facePairs(count: number, random: () => number): [string, string][] {
    const pairs: [string, string][] = [];
    const groups = shuffled(GROUPS, random);
    for (let i = 0; pairs.length < count / 2; i++) {
        const group = groups[Math.floor(i / 2) % groups.length];
        const faces = group === 'f' ? FLOWERS : group === 's' ? SEASONS : [group, group, group, group];
        pairs.push(i % 2 === 0 ? [faces[0], faces[1]] : [faces[2], faces[3]]);
    }
    return shuffled(pairs, random);
}

/** Pairs the faces that are still on the table (by group), in random order. */
export function pairsOfFaces(faces: readonly string[], random: () => number): [string, string][] {
    const byGroup = new Map<string, string[]>();
    for (const face of shuffled(faces, random)) byGroup.set(groupOf(face), [...(byGroup.get(groupOf(face)) ?? []), face]);
    const pairs: [string, string][] = [];
    for (const list of byGroup.values()) for (let i = 0; i + 1 < list.length; i += 2) pairs.push([list[i], list[i + 1]]);
    return shuffled(pairs, random);
}

/**
 * Puts the face pairs on the spots so that the board can be cleared: plays the game backwards on the empty
 * spots – two free spots get the same pair and leave – so that order is a way to win. Null when it got stuck
 * (try again); `tries` times before giving up.
 */
export function solvableDeal(spots: readonly Spot[], pairs: readonly [string, string][], random: () => number, tries = 60): string[] | null {
    for (let attempt = 0; attempt < tries; attempt++) {
        const faces: string[] = new Array(spots.length).fill('');
        let left = spots.map((spot, index) => ({ ...spot, index }));
        let ok = true;
        for (const [a, b] of pairs) {
            const free = freeTiles(left);
            if (free.length < 2) {
                ok = false;
                break;
            }
            // prefer spots high up, so the deal does not leave lone towers for the end
            const pick = shuffled(free, random).sort((p, q) => q.z - p.z + (random() - 0.5) * 2.5);
            const first = pick[0];
            const second = pick.find((s) => s !== first)!;
            faces[first.index] = a;
            faces[second.index] = b;
            left = left.filter((s) => s !== first && s !== second);
        }
        if (ok && left.length === 0) return faces;
    }
    return null;
}

/** A new deal of the layout: tiles with ids t0, t1… in layout order. */
export function deal(spots: readonly Spot[], random: () => number): Tile[] {
    const pairs = facePairs(spots.length, random);
    const faces = solvableDeal(spots, pairs, random) ?? shuffled(pairs.flat(), random);
    return spots.map((spot, i) => ({ id: `t${i}`, ...spot, face: faces[i] }));
}

/** The same tiles in the same places with their faces mixed again, so that the rest can be cleared when possible. */
export function reshuffle(tiles: readonly Tile[], random: () => number): Tile[] {
    const pairs = pairsOfFaces(tiles.map((t) => t.face), random);
    const faces = solvableDeal(tiles, pairs, random) ?? shuffled(tiles.map((t) => t.face), random);
    return tiles.map((t, i) => ({ ...t, face: faces[i] }));
}
