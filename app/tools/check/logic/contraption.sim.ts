/** „Верижна машина“: the rules, the puzzles' data, a reference machine for every puzzle (within its parts, robust to small shifts), and puzzles that need parts. Run with `node tools/check/logic.mjs contraption`. */
import { LEVELS, SHOP, type PartKind } from '../../../src/game/contraption/levels';
import { PART, fits, newShop, placePart, settle, tryMachine, type Placed } from '../../../src/game/contraption/machine';
import { basket, createContext, starsFor } from '../../../src/game/contraption/moves';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

{
    const ctx = { ...createContext({ pars: [1, 2] }), used: 1 };
    const won = basket(ctx);
    check('the basket with as few parts as can be: three stars, the next puzzle opens', won.events[0]?.type === 'won' && won.context.stars[0] === 3 && won.context.opened === 2);
    check('stars: par → 3, one more → 2, more → 1', starsFor(2, 2) === 3 && starsFor(3, 2) === 2 && starsFor(4, 2) === 1);
}

/** [kind, x, y, turns] */
type Spec = [PartKind, number, number, number];
const GOOD: Spec[][] = [
    [['plank', 81, 254, 1]],
    [['spring', 176, 261, 4], ['plank', 95, 131, 2]],
    [['plank', 79, 139, 1]],
    [['plank', 323, 228, 5], ['plank', 171, 351, 8]],
    [['spring', 138, 284, 4], ['plank', 29, 117, 1]],
    [['spring', 320, 67, 7], ['fan', 29, 181, 4]],
];
const placed = (specs: Spec[]): Placed[] => specs.map(([kind, x, y, n]) => ({ kind, x, y, angle: n * PART[kind].turn }));

for (const [i, level] of LEVELS.entries()) {
    const parts = placed(GOOD[i]);
    const counts: Record<string, number> = {};
    for (const p of parts) counts[p.kind] = (counts[p.kind] ?? 0) + 1;
    const shop = newShop(level);
    let all = true;
    for (const p of parts) {
        if (!fits(shop, level, p)) all = false;
        placePart(shop, p);
    }
    check(`puzzle ${i + 1} (${level.name}): the reference parts are in the box and fit where they go`, all && Object.entries(counts).every(([k, n]) => (level.parts[k as PartKind] ?? 0) >= n) && parts.length === level.par);
    check(`…the machine gets the ball into the basket`, tryMachine(level, parts) === 'basket');
    let ok = 0;
    for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (tryMachine(level, parts.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }))) === 'basket') ok++;
    check(`…and still does with every part shifted 3 px (at least 3 of 4)`, ok >= 3, `${ok} / 4`);
    check(`…and without parts the ball misses`, tryMachine(level, []) !== 'basket');
}

{
    // turning: a plank or a spring half a turn on is the same part, kept the right way up; a fan blows one way
    const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
    check('turning: a plank or a spring half a turn on is the same, a fan is not', near(settle('plank', Math.PI), 0) && near(settle('spring', Math.PI), 0) && near(settle('fan', Math.PI), Math.PI));
    check('…a plank past upright comes back the right way up', near(settle('plank', (5 * Math.PI) / 8), (-3 * Math.PI) / 8) && near(settle('plank', Math.PI / 2), Math.PI / 2) && near(settle('fan', (3 * Math.PI) / 2), -Math.PI / 2));
    // a flat plank just above the box: every tilt reaches into it, and half a turn is no way out („Няма място“)
    const level = LEVELS[1];
    const shop = newShop(level);
    const flat: Placed = { kind: 'plank', x: 120, y: SHOP.tray - 10, angle: 0 };
    const { turn, period } = PART.plank;
    const turns = Array.from({ length: Math.round(period / turn) - 1 }, (_, k) => ({ ...flat, angle: settle('plank', (k + 1) * turn) }));
    check('…a flat plank just over the box fits, but none of its turns do', fits(shop, level, flat) && turns.length === 7 && turns.every((t) => !fits(shop, level, t)));
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
