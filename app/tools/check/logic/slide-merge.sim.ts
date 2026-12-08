/** „Плъзни и слей“ logic: slides, merges, ids, spawns, the end, saved games, the machine, a bot. Run with `node tools/check/logic.mjs slide-merge`. */
import { SlideMergeLogic } from '../../../src/game/slide-merge/SlideMergeLogic';
import { createContext, saveOf, swipe } from '../../../src/game/slide-merge/moves';
import { DIRECTIONS, GOALS, SIZES, TOP_LEVEL, VANISH_POINTS, canMove, line, slide, spawn, topLevel, worth, type Direction, type Tile } from '../../../src/game/slide-merge/rules';
import type { SlideMergeContext } from '../../../src/game/slide-merge/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

/** A board from rows of levels (0 = empty); ids = place + 1. */
const board = (rows: number[][]): Tile[] =>
    rows.flat().flatMap((level, place) => (level ? [{ id: place + 1, level, place }] : []));
/** The levels in reading order. */
const levels = (tiles: readonly Tile[], size: number) => {
    const out = Array<number>(size * size).fill(0);
    for (const t of tiles) out[t.place] = t.level;
    return out.join(',');
};

// ---------------------------------------------------------------- the rules
check('lines run from the edge they slide to', line(4, 'left', 1).join() === '4,5,6,7' && line(4, 'right', 0).join() === '3,2,1,0' && line(4, 'up', 2).join() === '2,6,10,14' && line(4, 'down', 0).join() === '12,8,4,0');
{
    const b = board([[1, 1, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const left = slide(b, 4, 'left', 100);
    check('left: 1+1 → 2, the 2 slides beside it (no chain in one swipe)', levels(left.tiles, 4).startsWith('2,2,0,0') && left.made.join() === '2' && left.points === worth(2));
    const made = left.tiles.find((t) => t.from);
    check('the made treasure has a new id and knows its two', made?.id === 100 && made.from?.join() === '1,2' && left.nextId === 101);
    check('a treasure that only slides keeps its id', left.tiles.some((t) => t.id === 3 && t.place === 1));
    const right = slide(b, 4, 'right', 100);
    check('right: the pair nearest the edge merges first', levels(right.tiles, 4).startsWith('0,0,2,2'));
}
{
    const four = slide(board([[3, 3, 3, 3], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 4, 'left', 50);
    check('four equal → two of the next', levels(four.tiles, 4).startsWith('4,4,0,0') && four.points === 2 * worth(4));
    const three = slide(board([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 4, 'right', 50);
    check('three equal sliding right: the two at the edge merge', levels(three.tiles, 4).startsWith('0,0,2,3'));
    const gap = slide(board([[1, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 4, 'left', 50);
    check('equal ones with a gap between still meet', levels(gap.tiles, 4).startsWith('2,0,0,0'));
    const up = slide(board([[1, 0, 0], [1, 0, 0], [2, 0, 0]]), 3, 'up', 50);
    check('up: a column slides and merges', levels(up.tiles, 3) === '2,0,0,2,0,0,0,0,0');
    const down = slide(board([[1, 0, 0], [1, 0, 0], [2, 0, 0]]), 3, 'down', 50);
    check('down: the 2 stays, the ones merge above it', levels(down.tiles, 3) === '0,0,0,2,0,0,2,0,0');
    const stuck = slide(board([[1, 2, 0], [3, 0, 0], [0, 0, 0]]), 3, 'left', 50);
    check('a swipe that moves nothing is not a move', !stuck.moved && stuck.nextId === 50);
    const top = slide(board([[TOP_LEVEL, TOP_LEVEL, 1], [0, 0, 0], [0, 0, 0]]), 3, 'left', 50);
    check('two of the largest vanish for the bonus', top.vanished.length === 1 && top.vanished[0].ids.join() === '1,2' && top.points === VANISH_POINTS && levels(top.tiles, 3) === '1,0,0,0,0,0,0,0,0');
}
{
    const full = board([[1, 2, 1], [2, 1, 2], [1, 2, 1]]);
    check('a full board without equal neighbours is the end', !canMove(full, 3));
    check('equal neighbours (row or column) can still move', canMove(board([[1, 1, 2], [2, 3, 4], [5, 6, 7]]), 3) && canMove(board([[1, 2, 3], [1, 4, 5], [6, 7, 8]]), 3));
    check('nothing spawns on a full board', spawn(full, 3, 5, 99).tile === null);
    const places = new Set<number>();
    let seed = 7;
    let seconds = 0;
    for (let k = 0; k < 400; k++) {
        const s = spawn(board([[1, 0, 0], [0, 0, 0], [0, 0, 1]]), 3, seed, 99);
        seed = s.seed;
        places.add(s.tile!.place);
        if (s.tile!.level === 2) seconds++;
    }
    check('new treasures land on every empty place, never a taken one', places.size === 7 && !places.has(0) && !places.has(8));
    check('about one in ten is a silver coin', seconds > 20 && seconds < 70, `(${seconds} of 400)`);
}

// ---------------------------------------------------------------- moves
{
    for (const [level, size] of Object.entries(SIZES)) {
        const ctx = createContext({ level, seed: 11 });
        check(`${level}: ${size} × ${size} with two treasures, goal ${GOALS[level]}`, ctx.size === size && ctx.tiles.length === 2 && ctx.goal === GOALS[level] && ctx.score === 0);
    }
    const ctx = createContext({ level: 'hard', tiles: board([[1, 1, 0], [0, 0, 0], [0, 0, 0]]), seed: 3 });
    const step = swipe(ctx, 'left');
    check('a swipe merges, scores and adds one treasure', step.context.tiles.length === 2 && step.context.score === worth(2) && step.context.moves === 1 && step.events[0].type === 'slid');
    const blocked = swipe(createContext({ level: 'hard', tiles: board([[1, 0, 0], [0, 0, 0], [0, 0, 0]]) }), 'left');
    check('a blocked swipe is announced and changes nothing', blocked.events[0]?.type === 'blocked' && blocked.context.moves === 0 && blocked.context.tiles.length === 1);
    const goal = swipe(createContext({ level: 'hard', tiles: board([[6, 6, 0], [0, 0, 0], [0, 0, 0]]) }), 'left');
    check('making the goal is announced once, the game goes on', goal.events.some((e) => e.type === 'reached' && e.level === 7) && goal.context.reached && !goal.context.over);
    const again = swipe({ ...goal.context, tiles: board([[0, 7, 0], [6, 6, 0], [0, 0, 0]]) }, 'left');
    check('…and not again', !again.events.some((e) => e.type === 'reached'));
    const last = swipe(createContext({ level: 'hard', best: 3, tiles: board([[1, 1, 3], [4, 5, 4], [5, 4, 5]]), seed: 1 }), 'left');
    const over = last.events.find((e) => e.type === 'over');
    check('the swipe that fills the board for good ends the game', last.context.over && over?.type === 'over' && over.score === worth(2), JSON.stringify(levels(last.context.tiles, 3)));
    check('no swipes after the end', swipe(last.context, 'right').context === last.context);
    const saved = saveOf(step.context);
    const back = createContext({ level: 'hard', saved, best: 9 });
    check('a saved game comes back as it was', levels(back.tiles, 3) === levels(step.context.tiles, 3) && back.score === step.context.score && back.nextId === step.context.nextId && back.best === 9);
    check('a saved game of another level is ignored', createContext({ level: 'easy', saved, seed: 2 }).tiles.length === 2 && createContext({ level: 'easy', saved }).size === 5);
}

// ---------------------------------------------------------------- a bot plays
/** Empty places, a big corner and smooth rows score well (a short look ahead over the next treasure). */
function value(tiles: readonly Tile[], size: number): number {
    const grid = Array<number>(size * size).fill(0);
    for (const t of tiles) grid[t.place] = t.level;
    let score = (size * size - tiles.length) * 12;
    const top = topLevel(tiles);
    if (grid[0] === top) score += top * 8;
    for (let r = 0; r < size; r++)
        for (let c = 0; c < size; c++) {
            const here = grid[r * size + c];
            if (c + 1 < size) score -= Math.abs(here - grid[r * size + c + 1]) * 1.5 + (grid[r * size + c + 1] > here ? 3 : 0);
            if (r + 1 < size) score -= Math.abs(here - grid[(r + 1) * size + c]) * 1.5 + (grid[(r + 1) * size + c] > here ? 3 : 0);
        }
    return score;
}

function choose(ctx: SlideMergeContext): Direction | null {
    let best: Direction | null = null;
    let bestValue = -Infinity;
    for (const d of DIRECTIONS) {
        const r = slide(ctx.tiles, ctx.size, d, ctx.nextId);
        if (!r.moved) continue;
        let v = r.points * 0.5;
        // the next swipe, the treasure aside
        let follow = -Infinity;
        for (const d2 of DIRECTIONS) {
            const r2 = slide(r.tiles, ctx.size, d2, r.nextId);
            if (r2.moved) follow = Math.max(follow, value(r2.tiles, ctx.size) + r2.points * 0.5);
        }
        v += Number.isFinite(follow) ? follow : value(r.tiles, ctx.size) - 500;
        if (v > bestValue) {
            bestValue = v;
            best = d;
        }
    }
    return best;
}

const results: Record<string, number[]> = {};
for (const level of Object.keys(SIZES)) {
    const games = 12;
    const tops: number[] = [];
    let bad = 0;
    for (let g = 0; g < games; g++) {
        let ctx = createContext({ level, seed: 1000 + g * 7919 });
        for (let turn = 0; turn < 20000 && !ctx.over; turn++) {
            const d = choose(ctx);
            if (!d) break;
            const step = swipe(ctx, d);
            const ids = new Set(step.context.tiles.map((t) => t.id));
            const places = new Set(step.context.tiles.map((t) => t.place));
            if (ids.size !== step.context.tiles.length || places.size !== step.context.tiles.length) bad++;
            ctx = step.context;
        }
        tops.push(topLevel(ctx.tiles));
    }
    results[level] = tops;
    const reached = tops.filter((t) => t >= GOALS[level]).length;
    check(`${level}: the bot's games keep every id and place once`, bad === 0);
    check(`${level}: the goal (${GOALS[level]}) can be reached`, reached > 0, `(bot: ${reached} of ${games}; largest ${tops.join(' ')})`);
}

{
    const logic = new SlideMergeLogic();
    let overs = 0;
    logic.on$('over').subscribe(() => overs++);
    logic.start({ level: 'hard', tiles: board([[1, 1, 3], [4, 5, 4], [5, 4, 5]]), seed: 1 });
    check('starts playing', logic.snapshot?.hasTag('playing') === true);
    logic.send({ type: 'SWIPE', direction: 'left' });
    check('the last swipe → over', logic.snapshot?.hasTag('over') === true && overs === 1);
    logic.send({ type: 'NEW_GAME', level: 'easy', best: 40 });
    check('a new game of 5 × 5 with its record', logic.snapshot?.hasTag('playing') === true && logic.snapshot.context.size === 5 && logic.snapshot.context.best === 40 && logic.snapshot.context.tiles.length === 2);
    logic.stop();
}

if (failures) {
    console.error(`✗ slide-merge.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ slide-merge.sim.ts: all passed');
