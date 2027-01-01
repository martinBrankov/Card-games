/** „Няма повече ходове“ in the patiences: a game that leads nowhere ends, one that can go on does not. */
import * as klondike from '../../../src/game/klondike/moves';
import * as kr from '../../../src/game/klondike/rules';
import { KlondikeLogic } from '../../../src/game/klondike/KlondikeLogic';
import * as spider from '../../../src/game/spider/moves';
import * as sr from '../../../src/game/spider/rules';
import * as freecell from '../../../src/game/freecell/moves';
import * as fr from '../../../src/game/freecell/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => { if (!ok) failures++; console.log(`${ok ? '✓' : '✗'} ${name} ${info}`); };
const k = (text: string, up = true): kr.KCard[] => text.split(' ').filter(Boolean).map((id) => ({ id, rank: ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'].indexOf(id.slice(0, -1)), suit: id.slice(-1) as kr.Suit, up }));
const table = (columns: kr.KCard[][], stock = '', waste = ''): kr.Table => ({ stock: k(stock, false), waste: k(waste), foundations: [[], [], [], []], tableau: [...columns, ...Array.from({ length: 7 - columns.length }, () => [])] });

// ---- Клондайк by hand
const blocked = [[...k('2S 3S', false), ...k('9H')], k('KS 5D'), k('KH 5H'), k('KD 7D'), k('KC 7H'), k('QS JS'), k('QC 3D')];
check('nothing fits anywhere: dead', kr.goOn(table(blocked), 1) === 'dead');
check('a card in the stock that fits: not dead', JSON.stringify(kr.goOn(table(blocked, '4D 8S 2H'), 1)) === '{"move":"draw"}');
check('cards in the stock that never fit: dead', kr.goOn(table(blocked, '9D JD'), 1) === 'dead');
check('by three only every third card can be played: 8♠ stays under', kr.goOn(table(blocked, '2H 8S 9D'), 3) === 'dead' && kr.goOn(table(blocked, '8S 2H 9D'), 3) !== 'dead');
// the same red nine between two black tens, back and forth
check('a move back and forth is no way on', kr.goOn(table([k('10S 9H'), k('10C'), k('KD 5D'), k('KH 5H'), [...k('2C', false), ...k('7D')], k('KS QS'), k('KC QC')]), 1) === 'dead');
check('the same with a card to uncover under it', kr.goOn(table([[...k('AS', false), ...k('9H')], k('10C'), k('KD 5D'), k('KH 5H'), k('KS QS'), k('KC QC'), k('7D')]), 1) !== 'dead');

// ---- the machine ends and goes back
{
    const logic = new KlondikeLogic();
    logic.start({ seed: 5 });
    check('a new deal plays', logic.snapshot!.hasTag('playing'));
    Object.assign(logic.snapshot!.context.table, table(blocked, '9D JD'));
    logic.send({ type: 'DRAW' });
    check('the last way on is gone with a drawn card: the end', logic.snapshot!.hasTag('stuck'));
    logic.send({ type: 'UNDO' });
    logic.send({ type: 'NEW', mode: 'one', seed: 5 });
    check('a new deal plays again', logic.snapshot!.hasTag('playing'));
    logic.stop();
}

/** Plays `deals` deals by the hints; what came of them and the slowest answer. */
function play<C extends { table: any; stuck: boolean }>(name: string, deals: number, start: (seed: number) => C, step: (c: C) => C | null, won: (c: C) => boolean, dead: (c: C) => unknown): void {
    let [wins, ended, open, slowest, wrong] = [0, 0, 0, 0, 0];
    for (let seed = 1; seed <= deals; seed++) {
        let c = start(seed);
        for (let i = 0; i < 200 && !won(c) && !c.stuck; i++) {
            const t = performance.now();
            const next = step(c);
            slowest = Math.max(slowest, performance.now() - t);
            if (!next) break;
            c = next;
        }
        if (won(c)) wins++;
        else if (c.stuck) { ended++; if (dead(c) !== 'dead') wrong++; }
        else open++;
    }
    console.log(`  ${name}: ${wins} won, ${ended} ended, ${open} open; the slowest move ${slowest.toFixed(0)} ms`);
    check(`${name}: games without a way on end`, ended > 0 && !wrong);
}
for (const mode of ['one', 'three'] as const) play(`klondike ${mode}`, 6, (seed) => klondike.createContext({ seed, mode }), (c) => {
    const move = (klondike.hint(c).events[0] as any).move;
    return move === null ? null : move === 'draw' ? klondike.drawCards(c).context : klondike.move(c, move).context;
}, (c) => kr.won(c.table), (c) => kr.goOn(c.table, mode === 'one' ? 1 : 3));
for (const suits of [1, 2, 4] as const) play(`spider ${suits}`, 4, (seed) => spider.createContext({ seed, suits }), (c) => {
    const move = (spider.hint(c).events[0] as any).move;
    return move === null ? null : move === 'deal' ? spider.dealCards(c).context : spider.move(c, move).context;
}, (c) => sr.won(c.table), (c) => sr.goOn(c.table));
for (const cells of [4, 2]) play(`freecell ${cells}`, 4, (seed) => freecell.createContext({ seed, cells }), (c) => {
    const move = (freecell.hint(c).events[0] as any).move;
    return move === null ? null : freecell.move(c, move).context;
}, (c) => fr.won(c.table), (c) => fr.goOn(c.table));

console.log(failures ? `✗ ${failures} failed` : '✓ all passed');
process.exit(failures ? 1 : 0);
