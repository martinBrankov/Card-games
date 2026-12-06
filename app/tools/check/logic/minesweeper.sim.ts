/** „Миночистач“ logic: mines laid after the first tap, flood fill, chord, flags, win, loss, the machine. Run with `node tools/check/logic.mjs minesweeper`. */
import { MinesLogic } from '../../../src/game/minesweeper/MinesLogic';
import { createContext, flag, flagsLeft, reveal, won } from '../../../src/game/minesweeper/moves';
import { LEVELS, countAround, layMines, neighbours } from '../../../src/game/minesweeper/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

// ---- laying mines
for (const [name, level] of Object.entries(LEVELS)) {
    const fields = Array.from({ length: 50 }, (_, i) => ({ safe: (i * 37) % (level.rows * level.cols), field: layMines(level, (i * 37) % (level.rows * level.cols), seeded(i + 1)) }));
    check(`${name}: ${level.mines} mines every time`, fields.every((f) => f.field.filter(Boolean).length === level.mines));
    check(`${name}: never on the first cell or around it`, fields.every((f) => !f.field[f.safe] && neighbours(f.safe, level.rows, level.cols).every((n) => !f.field[n])));
}
check('corner has 3 neighbours, middle 8', neighbours(0, 9, 9).length === 3 && neighbours(40, 9, 9).length === 8);

// ---- a fixed field 3 × 3 (easy is 9 × 9: use a hand-made one through `field`)
{
    // 9 × 9 with mines at (0,0) and (0,1); the rest empty
    const field = new Array<boolean>(81).fill(false);
    field[0] = true;
    field[1] = true;
    const ctx = createContext({ field });
    check('counts around', countAround(field, 9, 9)[9] === 2 && countAround(field, 9, 9)[2] === 1 && countAround(field, 9, 9)[80] === 0);
    const opened = reveal(ctx, 80, Math.random, 1000);
    check('a cell without mines around opens its whole area', opened.context.revealed.filter(Boolean).length === 79 && opened.events.some((e) => e.type === 'won'), `opened ${opened.context.revealed.filter(Boolean).length}`);
    check('winning flags every mine', opened.context.flags[0] && opened.context.flags[1] && flagsLeft(opened.context) === 0);
    const boom = reveal(ctx, 0);
    check('a mine ends the game', boom.context.exploded === 0 && boom.events.some((e) => e.type === 'lost') && boom.context.finishedAt !== null);
    check('nothing opens after the end', reveal(boom.context, 80).context === boom.context);
    const flagged = flag(ctx, 0).context;
    check('a flagged cell does not open', reveal(flagged, 0).context === flagged && flagsLeft(flagged) === 1);
    check('a flag comes off again', !flag(flagged, 0).context.flags[0]);
    // chord: open the number at 10 (row 1, col 1: mines 0 and 1 around → 2), flag both, then tap 10
    let c = reveal(ctx, 10).context;
    check('a number opens alone', c.revealed[10] && c.revealed.filter(Boolean).length === 1);
    const before = reveal(c, 10).context;
    check('a number without its flags does nothing', before.revealed.filter(Boolean).length === 1);
    c = flag(flag(c, 0).context, 1).context;
    const chord = reveal(c, 10);
    check('a number with all its flags opens the rest around it', chord.context.revealed[9] && chord.context.revealed[11] && chord.context.revealed[19] && !chord.context.exploded);
    // a wrong flag: chord sets off the mine
    const wrongFlag = flag(flag(reveal(ctx, 10).context, 0).context, 9).context;
    check('a chord with a wrong flag hits the mine', reveal(wrongFlag, 10).context.exploded === 1);
}

// ---- whole games: a player who only opens safe cells always wins; the first tap never loses
{
    let wins = 0;
    let safeFirst = 0;
    for (let g = 0; g < 60; g++) {
        const level = ['easy', 'medium', 'hard'][g % 3];
        const random = seeded(500 + g);
        let ctx = createContext({ level });
        const size = ctx.rows * ctx.cols;
        const first = reveal(ctx, Math.floor(random() * size), random);
        ctx = first.context;
        if (!ctx.exploded && first.context.revealed.filter(Boolean).length > 1) safeFirst++;
        for (let cell = 0; cell < size && !ctx.finishedAt; cell++) if (!ctx.field[cell] && !ctx.revealed[cell]) ctx = reveal(ctx, cell).context;
        if (won(ctx)) wins++;
    }
    check('60 games: the first tap opens an area', safeFirst === 60, `${safeFirst}/60`);
    check('60 games: opening every safe cell wins', wins === 60, `${wins}/60`);
}

// ---- the machine
{
    const logic = new MinesLogic();
    const seen: string[] = [];
    for (const type of ['started', 'exploded', 'won', 'lost'] as const) logic.on$(type).subscribe(() => seen.push(type));
    logic.start({ level: 'easy' });
    const tag = () => (['playing', 'won', 'lost'] as const).find((t) => logic.snapshot?.hasTag(t));
    check('starts playing, no mines yet', tag() === 'playing' && logic.snapshot?.context.field.length === 0 && seen[0] === 'started');
    logic.send({ type: 'REVEAL', cell: 40 });
    const ctx = logic.snapshot!.context;
    check('the first reveal lays the mines and starts the clock', ctx.field.length === 81 && ctx.startedAt !== null && !ctx.field[40]);
    const mine = ctx.field.findIndex(Boolean);
    logic.send({ type: 'FLAG', cell: mine });
    check('flag while playing', logic.snapshot!.context.flags[mine]);
    logic.send({ type: 'FLAG', cell: mine });
    logic.send({ type: 'REVEAL', cell: mine });
    check('a mine → lost', tag() === 'lost' && seen.includes('lost'));
    logic.send({ type: 'NEW_GAME', level: 'hard' });
    check('a new game of another level', tag() === 'playing' && logic.snapshot!.context.rows === 20 && logic.snapshot!.context.cols === 14 && logic.snapshot!.context.revealed.every((r) => !r));
    logic.stop();
}

if (failures) {
    console.error(`✗ minesweeper.sim.ts: ${failures} failed`);
    process.exit(1);
}
console.log('✓ minesweeper.sim.ts: all passed');
