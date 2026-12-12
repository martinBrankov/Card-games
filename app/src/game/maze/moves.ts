/**
 * „Лабиринт“ as pure steps: a new maze; `move` – the finger's cell: a neighbour through an open path is a step
 * (onto the trail's previous cell it is a step back), a cell further along a straight open corridor is walked step
 * by step, anything else is blocked. The goal reached ends the maze with stars.
 */
import { HEROES, LEVELS, makeMaze, nextRandom, passable, shortest, starsFor } from './rules';
import type { MazeContext, MazeEmitted } from './types';

export interface Step {
    context: MazeContext;
    events: MazeEmitted[];
}

export interface MazeInput {
    level?: string;
    seed?: number;
}

const levelOf = (level: string | undefined) => (level && LEVELS[level] ? level : 'easy');
const same = (context: MazeContext): Step => ({ context, events: [] });

export function createContext(input: MazeInput = {}, wins = 0, lastHero = -1): MazeContext {
    const level = levelOf(input.level);
    const { cols, rows } = LEVELS[level];
    const maze = makeMaze(cols, rows, Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)));
    const pick = nextRandom(maze.seed);
    let hero = Math.floor(pick.value * HEROES.length);
    if (hero === lastHero) hero = (hero + 1) % HEROES.length;
    const goal = cols * rows - 1;
    return { level, cols, rows, walls: maze.walls, goal, trail: [0], steps: 0, best: shortest(maze.walls, cols, 0, goal).length - 1, hero, wins, seed: pick.seed, done: false };
}

/** A new maze of a level (the stars of this visit stay when the level stays). */
export function newMaze(ctx: MazeContext | null, level: string, seed?: number): Step {
    const context = createContext({ level, seed: seed ?? ctx?.seed }, ctx && ctx.level === levelOf(level) ? ctx.wins : 0, ctx?.hero ?? -1);
    return { context, events: [{ type: 'started', level: context.level }] };
}

/** One step to a neighbour (or back), or null when a hedge is in the way. */
function stepTo(c: MazeContext, cell: number): MazeContext | null {
    const at = c.trail[c.trail.length - 1];
    if (!passable(c.walls, c.cols, at, cell)) return null;
    const back = c.trail.length > 1 && c.trail[c.trail.length - 2] === cell;
    return { ...c, trail: back ? c.trail.slice(0, -1) : [...c.trail, cell], steps: c.steps + 1 };
}

export function move(ctx: MazeContext, cell: number): Step {
    const at = ctx.trail[ctx.trail.length - 1];
    if (ctx.done || cell === at || cell < 0 || cell >= ctx.walls.length) return same(ctx);
    const dc = (cell % ctx.cols) - (at % ctx.cols);
    const dr = Math.floor(cell / ctx.cols) - Math.floor(at / ctx.cols);
    if (dc !== 0 && dr !== 0) return { context: ctx, events: [{ type: 'blocked' }] };
    // along a straight corridor, step by step (a hedge stops it where it stands)
    const unit = dr ? Math.sign(dr) * ctx.cols : Math.sign(dc);
    let c = ctx;
    let moved = false;
    let back = false;
    for (let k = 0; k < Math.abs(dc) + Math.abs(dr); k++) {
        const from = c.trail[c.trail.length - 1];
        const next = stepTo(c, from + unit);
        if (!next) break;
        back = next.trail.length < c.trail.length;
        c = next;
        moved = true;
    }
    if (!moved) return { context: ctx, events: [{ type: 'blocked' }] };
    const events: MazeEmitted[] = [{ type: 'moved', trail: c.trail, back }];
    if (c.trail[c.trail.length - 1] !== c.goal) return { context: c, events };
    events.push({ type: 'done', stars: starsFor(c.steps, c.best) });
    return { context: { ...c, wins: c.wins + 1, done: true }, events };
}
