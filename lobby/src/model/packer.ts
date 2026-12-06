/**
 * Packs banners of mixed shapes into a grid of square cells, without holes.
 *
 * 1. The next banner always goes to the first free cell (reading order), so the grid fills from the top.
 * 2. If the next banner does not fit there, one of the following `lookahead` banners that fits takes
 *    its turn; if none fits – or the banner was already passed over `lookahead` times, so the order
 *    moves by a few places at most – the banner is shrunk (`candidates`: smaller shapes, one cell
 *    at the end, which always fits).
 * 3. Gaps that are left (mostly at the bottom) are closed by growing a neighbouring banner over them,
 *    choosing the neighbour whose shape changes least.
 *
 * Pure: the same items and columns give the same tiles, so the result is tested in Node (`lobby/tests`).
 */
import { candidates, cellAspect, clampShape, type Shape } from './shapes';

export interface PackItem {
    id: string;
    /** The shape asked for (before clamping to the grid). */
    shape: Shape;
}

/** A placed banner, in cells: column `x`, row `y`. */
export interface Tile {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface PackOptions {
    columns: number;
    /** How many banners after the next one may take its turn. Default 2. */
    lookahead?: number;
    /** Grow banners over the gaps that are left. Default true. */
    fill?: boolean;
}

export interface Packed {
    tiles: Tile[];
    columns: number;
    rows: number;
    /** Free cells above the last row (0 = a full rectangle). */
    holes: number;
}

/** Which tile covers each cell. Rows are added as tiles reach them. */
class Occupancy {
    private readonly cells: (Tile | null)[][] = [];

    constructor(readonly columns: number) {}

    get rowCount(): number {
        return this.cells.length;
    }

    at(x: number, y: number): Tile | null {
        if (x < 0 || x >= this.columns || y < 0) return null;
        return this.cells[y]?.[x] ?? null;
    }

    isFree(x: number, y: number): boolean {
        return x >= 0 && x < this.columns && y >= 0 && !this.at(x, y);
    }

    fits(x: number, y: number, shape: Shape): boolean {
        if (x + shape.w > this.columns) return false;
        for (let row = y; row < y + shape.h; row++) for (let col = x; col < x + shape.w; col++) if (!this.isFree(col, row)) return false;
        return true;
    }

    /** Marks the tile's cells (also after it grew). */
    put(tile: Tile): void {
        for (let row = tile.y; row < tile.y + tile.h; row++) {
            while (this.cells.length <= row) this.cells.push(new Array<Tile | null>(this.columns).fill(null));
            for (let col = tile.x; col < tile.x + tile.w; col++) this.cells[row][col] = tile;
        }
    }

    /** The first free cell in reading order (a new row when all are taken). */
    firstFree(): { x: number; y: number } {
        for (let y = 0; y < this.cells.length; y++) for (let x = 0; x < this.columns; x++) if (!this.cells[y][x]) return { x, y };
        return { x: 0, y: this.cells.length };
    }
}

/** Places every item; see the file comment for the rules. */
export function pack(items: readonly PackItem[], options: PackOptions): Packed {
    const columns = Math.max(1, Math.floor(options.columns));
    const lookahead = options.lookahead ?? 2;
    const grid = new Occupancy(columns);
    const queue = items.map((item) => ({ id: item.id, shape: clampShape(item.shape, columns), skipped: 0 }));
    const tiles: Tile[] = [];
    while (queue.length) {
        const { x, y } = grid.firstFree();
        // a banner that was passed over `lookahead` times goes now (shrunk if it must)
        const reach = queue[0].skipped >= lookahead ? 1 : lookahead + 1;
        let index = queue.slice(0, reach).findIndex((item) => grid.fits(x, y, item.shape));
        let shape: Shape;
        if (index >= 0) shape = queue[index].shape;
        else {
            index = 0;
            shape = candidates(queue[0].shape).find((s) => grid.fits(x, y, s)) ?? { w: 1, h: 1 };
        }
        for (let i = 0; i < index; i++) queue[i].skipped++;
        const tile = { id: queue[index].id, x, y, w: shape.w, h: shape.h };
        queue.splice(index, 1);
        grid.put(tile);
        tiles.push(tile);
    }
    const rows = tiles.reduce((max, t) => Math.max(max, t.y + t.h), 0);
    if (!(options.fill ?? true)) return { tiles, columns, rows, holes: countHoles(grid, rows) };
    justifyLastBand(tiles, columns, rows);
    const filled = new Occupancy(columns);
    for (const tile of tiles) filled.put(tile);
    fillGaps(filled, tiles, rows);
    return { tiles, columns, rows, holes: countHoles(filled, rows) };
}

/**
 * The last band – the tiles under the lowest line that no tile crosses – often ends before the
 * right edge (two banners of a small kind on a wide screen). Its column lines are stretched to the
 * full width, so every banner of the band widens a little, instead of one banner taking all the room.
 */
function justifyLastBand(tiles: Tile[], columns: number, rows: number): void {
    let top = 0;
    for (let y = rows - 1; y > 0; y--) {
        if (tiles.every((t) => t.y >= y || t.y + t.h <= y)) {
            top = y;
            break;
        }
    }
    const band = tiles.filter((t) => t.y >= top);
    const used = band.reduce((max, t) => Math.max(max, t.x + t.w), 0);
    if (!band.length || used >= columns) return;
    const line = (b: number) => Math.round((b * columns) / used); // strictly increasing, as columns > used
    for (const t of band) {
        const right = line(t.x + t.w);
        t.x = line(t.x);
        t.w = right - t.x;
    }
}

interface Growth {
    tile: Tile;
    next: Tile;
}

/** Closes free cells above `rows` by growing a neighbour over them, until nothing changes. */
function fillGaps(grid: Occupancy, tiles: Tile[], rows: number): void {
    const asked = new Map(tiles.map((t) => [t, cellAspect(t)]));
    let changed = true;
    while (changed) {
        changed = false;
        scan: for (let y = 0; y < rows; y++) {
            for (let x = 0; x < grid.columns; x++) {
                if (!grid.isFree(x, y)) continue;
                const best = growthsInto(grid, x, y, rows)
                    .map((g) => ({ g, cost: Math.abs(Math.log(cellAspect(g.next) / asked.get(g.tile)!)) }))
                    .sort((a, b) => a.cost - b.cost)[0];
                if (!best) continue;
                Object.assign(best.g.tile, best.g.next);
                grid.put(best.g.tile);
                changed = true;
                break scan;
            }
        }
    }
}

/** Every way one neighbour of the free cell (x, y) can grow over the free cells next to it. */
function growthsInto(grid: Occupancy, x: number, y: number, rows: number): Growth[] {
    const out: Growth[] = [];
    const columnFree = (col: number, top: number, h: number) => Array.from({ length: h }, (_, i) => top + i).every((row) => grid.isFree(col, row));
    const rowFree = (row: number, left: number, w: number) => row < rows && Array.from({ length: w }, (_, i) => left + i).every((col) => grid.isFree(col, row));

    const left = grid.at(x - 1, y);
    if (left && left.x + left.w === x) {
        let k = 0;
        while (columnFree(x + k, left.y, left.h) && x + k < grid.columns) k++;
        if (k) out.push({ tile: left, next: { ...left, w: left.w + k } });
    }
    const up = grid.at(x, y - 1);
    if (up && up.y + up.h === y) {
        let k = 0;
        while (rowFree(y + k, up.x, up.w)) k++;
        if (k) out.push({ tile: up, next: { ...up, h: up.h + k } });
    }
    let end = x;
    while (grid.isFree(end, y)) end++;
    const right = grid.at(end, y);
    if (right && right.x === end) {
        let k = 0;
        while (right.x - k - 1 >= x && columnFree(right.x - k - 1, right.y, right.h)) k++;
        if (k) out.push({ tile: right, next: { ...right, x: right.x - k, w: right.w + k } });
    }
    let bottom = y;
    while (bottom < rows && grid.isFree(x, bottom)) bottom++;
    const down = grid.at(x, bottom);
    if (down && down.y === bottom) {
        let k = 0;
        while (down.y - k - 1 >= y && rowFree(down.y - k - 1, down.x, down.w)) k++;
        if (k) out.push({ tile: down, next: { ...down, y: down.y - k, h: down.h + k } });
    }
    return out;
}

function countHoles(grid: Occupancy, rows: number): number {
    let holes = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < grid.columns; x++) if (grid.isFree(x, y)) holes++;
    return holes;
}
