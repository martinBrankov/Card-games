/** „Лабиринт“: perfect mazes (every cell reached, one way between cells), steps, hedges, going back, straight corridors, the star, stars. Run with `node tools/check/logic.mjs maze`. */
import { MazeLogic } from '../../../src/game/maze/MazeLogic';
import { createContext, move } from '../../../src/game/maze/moves';
import { LEVELS, WALL, destinations, makeMaze, passable, shortest, starsFor } from '../../../src/game/maze/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

for (const level of Object.keys(LEVELS)) {
    const { cols, rows } = LEVELS[level];
    let perfect = true;
    let dots = true;
    let bounded = true;
    let lengths: number[] = [];
    for (let seed = 1; seed <= 100; seed++) {
        const { walls } = makeMaze(cols, rows, seed);
        // a perfect maze: openings (counted once) = cells − 1, and every cell is reached
        let openings = 0;
        for (let cell = 0; cell < walls.length; cell++) {
            if (!(walls[cell] & WALL.E)) openings++;
            if (!(walls[cell] & WALL.S)) openings++;
        }
        const reach = walls.map((_, cell) => shortest(walls, cols, 0, cell).length > 0);
        perfect &&= openings === walls.length - 1 && reach.every(Boolean);
        // no opening through the outside edge, and openings agree on both sides
        for (let cell = 0; cell < walls.length; cell++) {
            const c = cell % cols;
            const r = Math.floor(cell / cols);
            bounded &&= (r > 0 || walls[cell] & WALL.N) && (r < rows - 1 || walls[cell] & WALL.S) && (c > 0 || walls[cell] & WALL.W) && (c < cols - 1 || walls[cell] & WALL.E) ? true : false;
            if (c < cols - 1) bounded &&= !(walls[cell] & WALL.E) === !(walls[cell + 1] & WALL.W);
        }
        const goal = walls.length - 1;
        const path = shortest(walls, cols, 0, goal);
        lengths.push(path.length - 1);
        for (let i = 0; i < path.length - 1;) {
            const targets = destinations(walls, cols, path[i], goal);
            const open = [1, -1, cols, -cols].filter(d => passable(walls, cols, path[i], path[i] + d));
            dots &&= targets.length === open.length;
            const next = targets.find(cell => path.indexOf(cell) > i);
            if (next === undefined) {
                dots = false;
                break;
            }
            const j = path.indexOf(next);
            dots &&= j - i === Math.abs(next % cols - path[i] % cols) + Math.abs(Math.floor(next / cols) - Math.floor(path[i] / cols));
            if (next !== goal) dots &&= destinations(walls, cols, next, goal).includes(path[i]);
            i = j;
        }
        dots &&= destinations(walls, cols, goal, goal).length === 0;
    }
    check(level + ' · точки във всяка посока, връщане и достигане на звездата', dots);
    lengths = lengths.sort((a, b) => a - b);
    check(`${level} ${cols}×${rows}: perfect mazes closed at the edge`, perfect && bounded, `the way is ${lengths[0]}–${lengths[lengths.length - 1]} steps`);
}
{
    const c = createContext({ level: 'easy', seed: 3 });
    const way = shortest(c.walls, c.cols, 0, c.goal);
    const wrongNeighbour = [1, c.cols].find((n) => !passable(c.walls, c.cols, 0, n));
    if (wrongNeighbour !== undefined) check('a hedge blocks the way', move(c, wrongNeighbour).events[0].type === 'blocked');
    check('a corner cell (not in line) is blocked', move(c, c.cols + 1).events[0].type === 'blocked');
    const one = move(c, way[1]).context;
    check('a step through an open path', one.trail.length === 2 && one.steps === 1);
    const back = move(one, 0);
    check('going back rolls the trail back', back.context.trail.length === 1 && back.context.steps === 2 && back.events.some((e) => e.type === 'moved' && e.back));
    let walk = c;
    for (const cell of way.slice(1)) walk = move(walk, cell).context;
    check('the star reached ends the maze with three stars', walk.done && walk.wins === 1 && starsFor(walk.steps, walk.best) === 3);
    check('stars: fewer for a long way', starsFor(c.best + 4, c.best) === 3 && starsFor(c.best * 3, c.best) === 1);
}
{
    // a straight corridor walked in one move: find two cells in a line with open paths between them
    let found = false;
    for (let seed = 1; seed < 50 && !found; seed++) {
        const c = createContext({ level: 'hard', seed });
        if (passable(c.walls, c.cols, 0, 1) && passable(c.walls, c.cols, 1, 2)) {
            const s = move(c, 2);
            found = s.context.trail.join() === '0,1,2' && s.context.steps === 2;
            check('a straight corridor is walked in one move', found);
        }
    }
}
for (const level of Object.keys(LEVELS)) {
    const logic = new MazeLogic();
    logic.start({ level, seed: 21 });
    const c = logic.snapshot!.context;
    for (const cell of shortest(c.walls, c.cols, 0, c.goal).slice(1)) logic.send({ type: 'MOVE', cell });
    check(`${level}: the shortest way reaches the star`, logic.snapshot!.hasTag('done') && logic.snapshot!.context.wins === 1);
    const hero = logic.snapshot!.context.hero;
    logic.send({ type: 'NEXT' });
    const next = logic.snapshot!.context;
    check(`${level}: the next maze is new, with another animal`, logic.snapshot!.hasTag('playing') && next.walls.join() !== c.walls.join() && next.hero !== hero && next.wins === 1);
    logic.destroy();
}
if (failures) {
    console.log(`\n${failures} failed`);
    process.exit(1);
}
