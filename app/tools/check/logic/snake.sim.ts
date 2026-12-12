/** „Змия“: steps, wrapping and walls, turns (no way back, two queued), eating and growing, gems, speed, crashes, and a bot that eats a lot. Run with `node tools/check/logic.mjs snake`. */
import { SnakeLogic } from '../../../src/game/snake/SnakeLogic';
import { createContext, tick, turn } from '../../../src/game/snake/moves';
import { COLS, DELTA, GEM_EVERY, LEVELS, ROWS, placeStones, stepFrom, stepMs, type Dir } from '../../../src/game/snake/rules';
import type { SnakeContext } from '../../../src/game/snake/types';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    check('a step right off the edge wraps on easy and hits the wall on medium', stepFrom(COLS - 1, 'right', true) === 0 && stepFrom(COLS - 1, 'right', false) === -1 && stepFrom(0, 'up', true) === (ROWS - 1) * COLS);
    const st = placeStones(10, 7).stones;
    check('ten stones, none touching another, none on the start row', st.length === 10 && st.every((a) => !st.some((b) => b !== a && Math.abs((a % COLS) - (b % COLS)) <= 1 && Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS)) <= 1)) && st.every((c) => Math.abs(Math.floor(c / COLS) - ROWS / 2) > 1));
    check('the step gets shorter every 5 meals, not below 60 ms', stepMs('easy', 0) === 190 && stepMs('easy', 5) === 181 && stepMs('hard', 999) === 60);
}
{
    let c = createContext({ level: 'medium', seed: 3 });
    const head = c.snake[0];
    c = tick(c).context;
    check('it waits for the first turn', c.snake[0] === head && c.waiting);
    c = turn(c, 'left').context;
    check('a way back at the start turns the snake round', c.dir === 'left' && c.snake[0] === head - 2 && !c.waiting);
    c = turn(c, 'right').context;
    check('a way back while crawling is ignored', c.turns.length === 0);
    c = turn(turn(c, 'up').context, 'right').context;
    check('two quick turns are queued', c.turns.join() === 'up,right');
    const h0 = c.snake[0];
    c = tick(c).context;
    check('a step takes the first queued turn', c.snake[0] === h0 - COLS && c.dir === 'up');
    const len = c.snake.length;
    c = { ...c, food: stepFrom(c.snake[0], 'right', false), turns: [] as Dir[], dir: 'right' as Dir };
    const ate = tick(c);
    check('eating grows the snake and moves the food', ate.context.snake.length === len + 1 && ate.context.food !== c.food && ate.events.some((e) => e.type === 'ate'));
    const wall: SnakeContext = { ...createContext({ level: 'medium', seed: 1 }), waiting: false, snake: [COLS - 1, COLS - 2, COLS - 3], dir: 'right' };
    check('a wall ends it on medium', tick(wall).context.over);
    const round: SnakeContext = { ...createContext({ level: 'easy', seed: 1 }), waiting: false, snake: [COLS - 1, COLS - 2, COLS - 3], dir: 'right', food: 100 };
    check('…but leads round on easy', tick(round).context.snake[0] === 0);
    const self: SnakeContext = { ...createContext({ level: 'easy', seed: 1 }), waiting: false, snake: [5 * COLS + 5, 5 * COLS + 6, 6 * COLS + 6, 6 * COLS + 5, 6 * COLS + 4], dir: 'down', food: 0 };
    check('biting itself ends it', tick(self).context.over);
    const chase: SnakeContext = { ...createContext({ level: 'easy', seed: 1 }), waiting: false, snake: [5 * COLS + 5, 5 * COLS + 6, 6 * COLS + 6, 6 * COLS + 5], dir: 'down', food: 0 };
    check('…but moving into the square the tail just left is fine', !tick(chase).context.over);
}

/** Shortest way to the food (or the gem), not into the body (except the tail that will move), else any safe step. */
function bot(ctx: SnakeContext): Dir {
    const { wrap } = LEVELS[ctx.level];
    const blocked = new Set([...ctx.snake.slice(0, -1), ...ctx.stones]);
    const goals = new Set([ctx.food, ...(ctx.gem ? [ctx.gem.cell] : [])]);
    const first = new Map<number, Dir>();
    const queue: number[] = [];
    for (const d of Object.keys(DELTA) as Dir[]) {
        const n = stepFrom(ctx.snake[0], d, wrap);
        if (n < 0 || blocked.has(n) || first.has(n)) continue;
        first.set(n, d);
        queue.push(n);
    }
    while (queue.length) {
        const cell = queue.shift() as number;
        if (goals.has(cell)) return first.get(cell) as Dir;
        for (const d of Object.keys(DELTA) as Dir[]) {
            const n = stepFrom(cell, d, wrap);
            if (n < 0 || blocked.has(n) || first.has(n)) continue;
            first.set(n, first.get(cell) as Dir);
            queue.push(n);
        }
    }
    return [...first.values()][0] ?? ctx.dir;
}

for (const level of Object.keys(LEVELS)) {
    const logic = new SnakeLogic();
    logic.start({ level, seed: 21 + level.length });
    let gems = 0;
    logic.on$('ate').subscribe((e) => e.gem && gems++);
    logic.send({ type: 'TURN', dir: 'right' });
    for (let k = 0; k < 6000 && logic.snapshot!.hasTag('playing'); k++) {
        logic.send({ type: 'TURN', dir: bot(logic.snapshot!.context) });
        logic.send({ type: 'TICK' });
    }
    const ctx = logic.snapshot!.context;
    check(`${level}: a greedy bot eats a lot through the machine`, ctx.eaten >= 25, `${ctx.eaten} meals (every ${GEM_EVERY} a gem: ${gems} eaten), score ${ctx.score}, length ${ctx.snake.length}, ${ctx.over ? 'crashed' : 'still crawling'}`);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
