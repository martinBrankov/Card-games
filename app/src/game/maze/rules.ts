/**
 * Rules of „Лабиринт“ (a garden maze for small children): green hedges, sandy paths, a little animal in the top
 * left corner and a gold star in the bottom right one. The child leads the animal with a finger along the paths –
 * hedges stop it, going back rolls its gold trail back. The star reached → „Браво!“, stars for how straight the way
 * was, and the next maze. Ages: the size of the maze. Every maze is perfect: one way between any two cells.
 */

/** Wall bits of a cell. */
export const WALL = { N: 1, E: 2, S: 4, W: 8 } as const;

export interface Level {
    cols: number;
    rows: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { cols: 4, rows: 5 },
    medium: { cols: 6, rows: 7 },
    hard: { cols: 8, rows: 10 },
};

/** The animals that walk the maze (the pictures of Двойки). */
export const HEROES = ['pairsAnimal1', 'pairsAnimal2', 'pairsAnimal3', 'pairsAnimal4', 'pairsAnimal5', 'pairsAnimal6', 'pairsAnimal7', 'pairsAnimal8'];

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

const STEPS = [
    { bit: WALL.N, back: WALL.S, dc: 0, dr: -1 },
    { bit: WALL.E, back: WALL.W, dc: 1, dr: 0 },
    { bit: WALL.S, back: WALL.N, dc: 0, dr: 1 },
    { bit: WALL.W, back: WALL.E, dc: -1, dr: 0 },
];

/** A perfect maze (a seeded walk that backtracks): each cell's wall bits. */
export function makeMaze(cols: number, rows: number, seed: number): { walls: number[]; seed: number } {
    const walls = Array(cols * rows).fill(15);
    const seen = Array(cols * rows).fill(false);
    let s = seed;
    const stack = [0];
    seen[0] = true;
    while (stack.length) {
        const cell = stack[stack.length - 1];
        const c = cell % cols;
        const r = Math.floor(cell / cols);
        const open = STEPS.filter((st) => {
            const nc = c + st.dc;
            const nr = r + st.dr;
            return nc >= 0 && nc < cols && nr >= 0 && nr < rows && !seen[nr * cols + nc];
        });
        if (!open.length) {
            stack.pop();
            continue;
        }
        const rnd = nextRandom(s);
        s = rnd.seed;
        const st = open[Math.floor(rnd.value * open.length)];
        const next = (r + st.dr) * cols + c + st.dc;
        walls[cell] &= ~st.bit;
        walls[next] &= ~st.back;
        seen[next] = true;
        stack.push(next);
    }
    return { walls, seed: s };
}

/** Whether two cells are next to each other with no hedge between them. */
export function passable(walls: number[], cols: number, a: number, b: number): boolean {
    const ac = a % cols;
    const ar = Math.floor(a / cols);
    const bc = b % cols;
    const br = Math.floor(b / cols);
    const st = STEPS.find((x) => x.dc === bc - ac && x.dr === br - ar);
    return !!st && (walls[a] & st.bit) === 0;
}

/** One tap target per open direction. Stop at the next turn, choice, dead end or star. */
export function destinations(walls: number[], cols: number, at: number, goal: number): number[] {
    const targets: number[] = [];
    if (at === goal) return targets;
    for (const { bit, back, dr, dc } of STEPS) {
        if (walls[at] & bit) continue;
        const stride = dr * cols + dc;
        let cell = at + stride;
        // Only a straight corridor has exactly the entry and opposite exit open.
        while (cell !== goal && walls[cell] === (15 ^ (bit | back))) cell += stride;
        targets.push(cell);
    }
    return targets;
}

/** The shortest way between two cells (cells, both ends included). */
export function shortest(walls: number[], cols: number, from: number, to: number): number[] {
    const prev = new Map<number, number>([[from, -1]]);
    const queue = [from];
    while (queue.length) {
        const cell = queue.shift()!;
        if (cell === to) break;
        for (const st of STEPS) {
            if (walls[cell] & st.bit) continue;
            const next = cell + st.dr * cols + st.dc;
            if (!prev.has(next)) {
                prev.set(next, cell);
                queue.push(next);
            }
        }
    }
    const path: number[] = [];
    for (let c = to; c !== -1 && prev.has(c); c = prev.get(c)!) path.unshift(c);
    return path;
}

/** Stars of a maze: by the steps taken against the shortest way (going back counts). */
export function starsFor(steps: number, best: number): number {
    if (steps <= best + 4) return 3;
    return steps <= best * 1.8 + 4 ? 2 : 1;
}
