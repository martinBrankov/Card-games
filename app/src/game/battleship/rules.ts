/** Rules of „Морска битка“ as pure functions: the fleet, placing, shots. No state, no Pixi. */

export const SIZE = 10;
export const CELLS = SIZE * SIZE;
/** Ship lengths of one fleet. */
export const FLEET: readonly number[] = [5, 4, 3, 3, 2];
export const COLUMNS: readonly string[] = ['А', 'Б', 'В', 'Г', 'Д', 'Е', 'Ж', 'З', 'И', 'К'];

/** A ship placed on a board: `size` cells from (`row`, `col`), going right (horizontal) or down. */
export interface Placement {
    size: number;
    row: number;
    col: number;
    horizontal: boolean;
}

/** A shot fired at a cell: a miss, or a hit. */
export type Shot = 'miss' | 'hit';
/** The shots at one board, by cell (null = not fired at). */
export type Shots = (Shot | null)[];

export type ShotResult = 'miss' | 'hit' | 'sunk';

export const emptyShots = (): Shots => Array<Shot | null>(CELLS).fill(null);
export const cellOf = (row: number, col: number) => row * SIZE + col;
export const rowOf = (cell: number) => Math.floor(cell / SIZE);
export const colOf = (cell: number) => cell % SIZE;

/** Cell name like „Д5“ (column letter, row number). */
export const cellName = (cell: number) => `${COLUMNS[colOf(cell)]}${rowOf(cell) + 1}`;

/** The cells a ship covers, or null when part of it is outside the board. */
export function shipCells(ship: Placement): number[] | null {
    const cells: number[] = [];
    for (let i = 0; i < ship.size; i++) {
        const row = ship.row + (ship.horizontal ? 0 : i);
        const col = ship.col + (ship.horizontal ? i : 0);
        if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
        cells.push(cellOf(row, col));
    }
    return cells.length ? cells : null;
}

/** All cells next to a cell, diagonals included. */
function neighbours(cell: number): number[] {
    const out: number[] = [];
    for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
            const row = rowOf(cell) + dr;
            const col = colOf(cell) + dc;
            if ((dr || dc) && row >= 0 && row < SIZE && col >= 0 && col < SIZE) out.push(cellOf(row, col));
        }
    }
    return out;
}

/** May `ship` stand next to `others`? Inside the board, no overlap, no touching – not even diagonally. */
export function canPlace(others: readonly Placement[], ship: Placement): boolean {
    const cells = shipCells(ship);
    if (!cells) return false;
    const taken = new Set<number>();
    for (const other of others) for (const c of shipCells(other) ?? []) taken.add(c);
    return cells.every((c) => !taken.has(c) && neighbours(c).every((n) => !taken.has(n)));
}

/** Is this a whole valid fleet: exactly the ships of FLEET, all legally placed? */
export function validFleet(ships: readonly (Placement | null)[]): boolean {
    if (ships.length !== FLEET.length || ships.some((s) => s === null)) return false;
    const placed = ships as Placement[];
    if ([...placed.map((s) => s.size)].sort().join() !== [...FLEET].sort().join()) return false;
    return placed.every((ship, i) => canPlace(placed.filter((_, j) => j !== i), ship));
}

/** A random valid fleet (ships in FLEET order). `random` gives numbers in [0, 1). */
export function randomFleet(random: () => number = Math.random): Placement[] {
    for (let attempt = 0; attempt < 500; attempt++) {
        const ships: Placement[] = [];
        for (const size of FLEET) {
            let placed: Placement | null = null;
            for (let tries = 0; tries < 200 && !placed; tries++) {
                const horizontal = random() < 0.5;
                const candidate = { size, horizontal, row: Math.floor(random() * SIZE), col: Math.floor(random() * SIZE) };
                if (canPlace(ships, candidate)) placed = candidate;
            }
            if (!placed) break;
            ships.push(placed);
        }
        if (ships.length === FLEET.length) return ships;
    }
    return systematicFleet();
}

/** A fixed valid fleet, in case chance keeps failing (it practically never does). */
function systematicFleet(): Placement[] {
    return FLEET.map((size, i) => ({ size, row: i * 2, col: 0, horizontal: true }));
}

/** The ship on a cell (its index), or -1. */
export function shipAt(ships: readonly Placement[], cell: number): number {
    return ships.findIndex((s) => shipCells(s)?.includes(cell));
}

/** Cycle through completely intact ships. A shore shot has no ship cell. */
export function firingShip(ships: readonly (Placement | null)[], damage: Shots, volley: number): { slot: number; cell: number } | null {
    const ready = ships.flatMap((ship, slot) => {
        const cells = ship && shipCells(ship);
        return cells && cells.every(cell => damage[cell] !== 'hit') ? [{ slot, cell: cells[Math.floor((cells.length - 1) / 2)] }] : [];
    });
    return ready.length ? ready[volley % ready.length] : null;
}

/** Is the ship hit on every cell? */
export function isSunk(ship: Placement, shots: Shots): boolean {
    return (shipCells(ship) ?? []).every((c) => shots[c] === 'hit');
}

/** Indices of the sunk ships. */
export function sunkShips(ships: readonly Placement[], shots: Shots): number[] {
    return ships.flatMap((s, i) => (isSunk(s, shots) ? [i] : []));
}

export const allSunk = (ships: readonly Placement[], shots: Shots) => ships.length > 0 && ships.every((s) => isSunk(s, shots));

/** A shot at `cell`: what it was, the new shots, and the ship it sank (index). Already-fired cells are refused (null). */
export function fire(ships: readonly Placement[], shots: Shots, cell: number): { shots: Shots; result: ShotResult; sunk: number | null } | null {
    if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS || shots[cell] !== null) return null;
    const index = shipAt(ships, cell);
    const next = [...shots];
    next[cell] = index < 0 ? 'miss' : 'hit';
    if (index < 0) return { shots: next, result: 'miss', sunk: null };
    const sunk = isSunk(ships[index], next);
    return { shots: next, result: sunk ? 'sunk' : 'hit', sunk: sunk ? index : null };
}
