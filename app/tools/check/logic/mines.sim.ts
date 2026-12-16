/** „Мини“ (the casino game) logic: the multipliers, placing the mines, opening, a mine, taking the win, clearing the field, the return. Run with `node tools/check/logic.mjs mines`. */
import { CasinoMinesLogic } from '../../../src/game/mines/CasinoMinesLogic';
import { cash, createContext, open, start } from '../../../src/game/mines/moves';
import { TILES, multiplier, placeMines } from '../../../src/game/mines/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
let seed = 3;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

for (let size = 3; size <= 9; size++) {
    const n = size * size;
    const c = createContext({ size, mineCount: n - 1 });
    const field = start(c, Array.from({ length: n - 1 }, (_, i) => i)).context;
    check(size + ' last safe tile', field.playing && !open(field, n - 1).context.playing && open(field, n).context === field);
    check(size + ' multiplier', multiplier(1, n - 1, n) === Math.floor(97 * n) / 100);
}
check('no safe tile yet: ×1', multiplier(0, 3) === 1);
check('3 mines, one safe tile: 25/22 × 0,97 = ×1,10', multiplier(1, 3) === 1.1, `${multiplier(1, 3)}`);
check('more mines grow faster', multiplier(3, 10) > multiplier(3, 3) && multiplier(5, 3) > multiplier(4, 3));
{
    const mines = placeMines(5, random);
    check('the mines: different tiles of the field', mines.length === 5 && new Set(mines).size === 5 && mines.every((m) => m >= 0 && m < TILES));
}
{
    let ctx = start(createContext({ balance: 1000, bet: 100, mineCount: 3 }), [0, 1, 2]).context;
    check('a round: the bet leaves the bank', ctx.balance === 900 && ctx.playing);
    ctx = open(ctx, 10).context;
    ctx = open(ctx, 11).context;
    check('two safe tiles', ctx.opened.length === 2 && ctx.playing);
    check('opening the same tile again changes nothing', open(ctx, 10).context === ctx);
    const banked = cash(ctx).context;
    check('taking the win: bet × multiplier', banked.balance === 900 + Math.floor(100 * multiplier(2, 3)) && !banked.playing);
    const boom = open(ctx, 1);
    check('a mine ends the round, the bet lost', boom.events[0].type === 'exploded' && !boom.context.playing && boom.context.balance === 900);
    let all = start(createContext({ balance: 1000, bet: 10, mineCount: 3 }), [0, 1, 2]).context;
    for (let i = 3; i < TILES; i++) all = open(all, i).context;
    check('every safe tile open: the win is taken by itself', !all.playing && all.balance === 990 + Math.floor(10 * multiplier(22, 3)), `${all.balance}`);
}
{
    // many rounds through the machine: open k tiles at random, then take the win
    const logic = new CasinoMinesLogic();
    logic.start({ balance: 100_000_000, bet: 100, mineCount: 5 });
    let staked = 0;
    let back = 0;
    for (let round = 0; round < 30000; round++) {
        logic.send({ type: 'START', mines: placeMines(5, random) });
        staked += 100;
        const k = 1 + (round % 6);
        const order = placeMines(TILES, random);
        for (let i = 0; i < k && logic.snapshot!.hasTag('playing'); i++) logic.send({ type: 'OPEN', index: order[i] });
        if (logic.snapshot!.hasTag('playing')) {
            logic.send({ type: 'CASH' });
            back += logic.snapshot!.context.lastWin ?? 0;
        }
    }
    const rtp = back / staked;
    check('30 000 rounds: the return is about 97 % (93 – 99 %)', rtp > 0.93 && rtp < 0.99, `${(rtp * 100).toFixed(1)} %`);
    logic.destroy();
}
console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
if (failures) process.exit(1);
