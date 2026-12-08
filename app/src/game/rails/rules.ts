/**
 * „Релси“ rules (pure): a grid of track tiles that turn by a quarter on a tap. A straight piece joins two
 * opposite sides, a curve two neighbouring ones, a crossing both pairs (two tracks over each other); grass
 * and rocks carry nothing. The train comes in from the left into the start row and must leave on the right
 * from the end row. A puzzle is made from a seed: a random track from start to end, the other cells filled
 * with random pieces, everything turned at random (a few pieces on the track bolted in place as hints).
 */

/** Sides: 0 north, 1 east, 2 south, 3 west. */
export type Side = 0 | 1 | 2 | 3;
export type TileKind = 'straight' | 'curve' | 'cross' | 'grass' | 'rock';

export interface Tile {
    kind: TileKind;
    /** Quarter turns clockwise (0–3). */
    turn: number;
    /** Bolted: it cannot be turned. */
    locked: boolean;
}

export interface Board {
    width: number;
    height: number;
    /** Row by row. */
    tiles: Tile[];
    /** The rows the train comes in (left) and leaves (right). */
    start: number;
    end: number;
}

export interface RailsMode {
    width: number;
    height: number;
    /** Share of the other cells that are rocks or grass. */
    empty: number;
}

/** Easy, normal, hard. */
export const MODES: RailsMode[] = [
    { width: 5, height: 6, empty: 0.25 },
    { width: 6, height: 7, empty: 0.2 },
    { width: 7, height: 8, empty: 0.15 },
];

const STEP: Record<Side, [number, number]> = { 0: [0, -1], 1: [1, 0], 2: [0, 1], 3: [-1, 0] };
const opposite = (s: Side): Side => ((s + 2) % 4) as Side;

/** The sides a tile joins: pairs [a, b] (a crossing has two). */
export function links(tile: Tile): [Side, Side][] {
    const r = (s: number) => ((s + tile.turn) % 4) as Side;
    if (tile.kind === 'straight') return [[r(0), r(2)]];
    if (tile.kind === 'curve') return [[r(0), r(1)]];
    if (tile.kind === 'cross') return [[0, 2], [1, 3]];
    return [];
}

/** Where a train entering `tile` from side `from` leaves it (null: it cannot). */
export function through(tile: Tile, from: Side): Side | null {
    for (const [a, b] of links(tile)) {
        if (a === from) return b;
        if (b === from) return a;
    }
    return null;
}

export const tileAt = (board: Board, x: number, y: number): Tile | null => (x >= 0 && y >= 0 && x < board.width && y < board.height ? board.tiles[y * board.width + x] : null);

/** One cell of the train's way: the cell and the sides it enters and leaves by. */
export interface Leg {
    x: number;
    y: number;
    from: Side;
    to: Side;
}

/** The train's way from the start as far as the track goes; `done` when it leaves on the right in the end row. */
export function trace(board: Board): { legs: Leg[]; done: boolean } {
    const legs: Leg[] = [];
    let x = 0;
    let y = board.start;
    let from: Side = 3;
    const seen = new Set<string>();
    for (;;) {
        const tile = tileAt(board, x, y);
        if (!tile) return { legs, done: false };
        const to = through(tile, from);
        if (to === null) return { legs, done: false };
        const key = `${x},${y},${from}`;
        if (seen.has(key)) return { legs, done: false };
        seen.add(key);
        legs.push({ x, y, from, to });
        if (x === board.width - 1 && y === board.end && to === 1) return { legs, done: true };
        const [dx, dy] = STEP[to];
        x += dx;
        y += dy;
        from = opposite(to);
    }
}

/** The board with the tile at (x, y) turned a quarter clockwise (locked tiles and grass / rocks do not turn). */
export function turnTile(board: Board, x: number, y: number): Board {
    const tile = tileAt(board, x, y);
    if (!tile || tile.locked || tile.kind === 'grass' || tile.kind === 'rock' || tile.kind === 'cross') return board;
    const tiles = board.tiles.slice();
    tiles[y * board.width + x] = { ...tile, turn: (tile.turn + 1) % 4 };
    return { ...board, tiles };
}

/** A seeded random number generator (mulberry32). */
export function random(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The piece and turn that join sides a and b. */
function pieceFor(a: Side, b: Side): Tile {
    if ((a + 2) % 4 === b) return { kind: 'straight', turn: a % 2, locked: false };
    // a curve's base joins 0 and 1; turned t it joins t and t+1
    const first = (b - a + 4) % 4 === 1 ? a : b;
    return { kind: 'curve', turn: first, locked: false };
}

/** A random track from (0, start) entering from the west to (width−1, end) leaving east. */
function randomTrack(mode: RailsMode, rand: () => number, start: number, end: number): Leg[] | null {
    const { width, height } = mode;
    const minLength = width + Math.floor(height / 2);
    const visited = new Set<string>();
    const legs: Leg[] = [];
    let tries = 0;
    const walk = (x: number, y: number, from: Side): boolean => {
        if (++tries > 20000) return false;
        visited.add(`${x},${y}`);
        if (x === width - 1 && y === end && legs.length + 1 >= minLength) {
            legs.push({ x, y, from, to: 1 });
            return true;
        }
        const sides = ([0, 1, 2, 3] as Side[]).filter((s) => s !== from).sort(() => rand() - 0.5);
        for (const to of sides) {
            const [dx, dy] = STEP[to];
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= width || ny >= height || visited.has(`${nx},${ny}`)) continue;
            legs.push({ x, y, from, to });
            if (walk(nx, ny, opposite(to))) return true;
            legs.pop();
        }
        visited.delete(`${x},${y}`);
        return false;
    };
    return walk(0, start, 3) ? legs : null;
}

/** Quarter turns to get a tile from `turn` to one that joins the same sides as `want` (a straight has two). */
export function turnsNeeded(tile: Tile, want: Tile): number {
    if (tile.kind !== want.kind || tile.kind === 'cross') return 0;
    const ok = tile.kind === 'straight' ? [want.turn % 2, (want.turn % 2) + 2] : [want.turn];
    return Math.min(...ok.map((t) => (t - tile.turn + 4) % 4));
}

export interface Puzzle {
    board: Board;
    /** The fewest taps that solve it. */
    par: number;
    /** The track it was made from, and each of its tiles as it should be turned. */
    track: Leg[];
    want: Tile[];
}

/** A puzzle of `mode` from `seed`. */
export function makePuzzle(mode: RailsMode, seed: number): Puzzle {
    const rand = random(seed * 7919 + mode.width * 31 + mode.height);
    for (;;) {
        const start = Math.floor(rand() * mode.height);
        const end = Math.floor(rand() * mode.height);
        const track = randomTrack(mode, rand, start, end);
        if (!track) continue;
        const tiles: Tile[] = [];
        for (let i = 0; i < mode.width * mode.height; i++) {
            const r = rand();
            tiles.push(r < mode.empty * 0.5 ? { kind: 'rock', turn: 0, locked: false } : r < mode.empty ? { kind: 'grass', turn: 0, locked: false } : r < mode.empty + 0.06 ? { kind: 'cross', turn: 0, locked: false } : { kind: rand() < 0.5 ? 'straight' : 'curve', turn: Math.floor(rand() * 4), locked: false });
        }
        const solved = track.map((leg) => pieceFor(leg.from, leg.to));
        let par = 0;
        track.forEach((leg, i) => {
            const want = solved[i];
            // a few pieces of the track bolted in place, as hints
            const locked = i > 0 && rand() < 0.12;
            const turn = locked ? want.turn : Math.floor(rand() * 4);
            const tile = { kind: want.kind, turn, locked };
            tiles[leg.y * mode.width + leg.x] = tile;
            par += turnsNeeded(tile, want);
        });
        const board: Board = { width: mode.width, height: mode.height, tiles, start, end };
        if (par >= 3 && !trace(board).done) return { board, par, track, want: solved };
    }
}
