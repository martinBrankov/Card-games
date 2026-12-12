/**
 * Rules of „Змия“ (our own snake game): a snake crawls one square a step on a 16 × 18 field, turns where the player
 * says (never straight back), grows by eating, speeds up every few meals; a gem shows up now and then for a short
 * while. Easy: the edges lead round to the other side. Medium: the edges are walls. Hard: walls and stones.
 */

export const COLS = 16;
export const ROWS = 18;

export type Dir = 'up' | 'down' | 'left' | 'right';

export interface Level {
    /** The edges lead round. */
    wrap: boolean;
    stones: number;
    /** The first step, ms. */
    start: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { wrap: true, stones: 0, start: 190 },
    medium: { wrap: false, stones: 0, start: 150 },
    hard: { wrap: false, stones: 10, start: 125 },
};

/** Meals between speed-ups; each takes this much off a step; the fastest step. */
export const MEALS_PER_SPEED = 5;
export const SPEED_STEP = 9;
export const FASTEST = 60;
/** Points for a meal and for a gem (times the speed). */
export const MEAL_POINTS = 10;
export const GEM_POINTS = 50;
/** A gem comes after this many meals and stays this many steps. */
export const GEM_EVERY = 6;
export const GEM_STEPS = 45;

export const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };

/** The square one step on, or −1 into a wall (wrapping round when the level does). */
export function stepFrom(cell: number, dir: Dir, wrap: boolean): number {
    const [dx, dy] = DELTA[dir];
    let x = (cell % COLS) + dx;
    let y = Math.floor(cell / COLS) + dy;
    if (wrap) {
        x = (x + COLS) % COLS;
        y = (y + ROWS) % ROWS;
    } else if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return -1;
    return y * COLS + x;
}

export const stepMs = (level: string, eaten: number): number =>
    Math.max(FASTEST, (LEVELS[level] ?? LEVELS.easy).start - Math.floor(eaten / MEALS_PER_SPEED) * SPEED_STEP);

/** The speed step (1 …) for the score. */
export const speedOf = (eaten: number): number => 1 + Math.floor(eaten / MEALS_PER_SPEED);

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A free square (not snake, stone, food or gem), or −1 when the field is full. */
export function freeSquare(taken: Set<number>, seed: number): { cell: number; seed: number } {
    const free: number[] = [];
    for (let i = 0; i < COLS * ROWS; i++) if (!taken.has(i)) free.push(i);
    const r = nextRandom(seed);
    return { cell: free.length ? free[Math.floor(r.value * free.length)] : -1, seed: r.seed };
}

/** The snake at the start: three squares in the middle, heading right. */
export function startSnake(): number[] {
    const y = Math.floor(ROWS / 2);
    const x = Math.floor(COLS / 2) - 2;
    return [y * COLS + x + 2, y * COLS + x + 1, y * COLS + x];
}

/** Stones for the hard level: away from the start row and the edges' corners, not touching each other. */
export function placeStones(count: number, seed: number): { stones: number[]; seed: number } {
    const stones: number[] = [];
    const snakeRow = Math.floor(ROWS / 2);
    let s = seed;
    for (let tries = 0; stones.length < count && tries < 500; tries++) {
        const r = nextRandom(s);
        s = r.seed;
        const cell = Math.floor(r.value * COLS * ROWS);
        const x = cell % COLS;
        const y = Math.floor(cell / COLS);
        if (Math.abs(y - snakeRow) <= 1 || x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) continue;
        if (stones.some((t) => Math.abs((t % COLS) - x) <= 1 && Math.abs(Math.floor(t / COLS) - y) <= 1)) continue;
        stones.push(cell);
    }
    return { stones, seed: s };
}
