/** „Думи на дъска“: the bag, placing and scoring, the dictionary, whole games bot against bot, the machine. Run with `node tools/check/logic.mjs word-board`. */
import { WordBoardLogic } from '../../../src/game/word-board/WordBoardLogic';
import { botPlays, createContext, play } from '../../../src/game/word-board/moves';
import { BINGO, CENTER, LETTERS, PREMIUMS, SIZE, emptyBoard, evaluate, findMoves, fullBag } from '../../../src/game/word-board/rules';
import { DICTIONARY } from '../../../src/game/word-board/words';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};
const seeded = (seed: number) => {
    let s = seed;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const across = (row: number, col: number, word: string) => [...word].map((letter, i) => ({ cell: row * SIZE + col + i, letter }));

{
    const total = Object.values(LETTERS).reduce((s, [n]) => s + n, 0);
    check('86 tiles of 30 letters', total === 86 && fullBag(seeded(1)).length === 86 && Object.keys(LETTERS).length === 30);
    check('the bonus squares are symmetric', PREMIUMS.every((p, i) => p === PREMIUMS[(SIZE - 1 - Math.floor(i / SIZE)) * SIZE + (i % SIZE)] && p === PREMIUMS[(i % SIZE) * SIZE + Math.floor(i / SIZE)]));
    check('the dictionary holds over 1300 words, all in capitals', DICTIONARY.size > 1300 && [...DICTIONARY].every((w) => /^[А-Я]+$/.test(w)), String(DICTIONARY.size));
    const first = evaluate(emptyBoard(), across(5, 3, 'КОТКА'));
    check('КОТКА on the centre: К2 + О1×2 + Т1 + К2×2 + А1 = 10, the centre doubles → 20', first.ok && first.score === 20, first.ok ? String(first.score) : first.fault);
    check('the first word off the centre is refused', !evaluate(emptyBoard(), across(0, 0, 'КОТ')).ok);
    const board = emptyBoard();
    for (const p of across(5, 3, 'КОТКА')) board[p.cell] = p.letter;
    const cross = evaluate(board, [{ cell: 4 * SIZE + 4, letter: 'Н' }, { cell: 6 * SIZE + 4, letter: 'С' }]);
    check('a word down through a letter: НОС', cross.ok && cross.words.map((w) => w.word).join() === 'НОС', cross.ok ? cross.words.map((w) => w.word).join() : cross.fault);
    check('tiles not in one line are refused', !evaluate(board, [{ cell: 0, letter: 'А' }, { cell: 13, letter: 'Б' }]).ok);
    check('a word that does not touch is refused', !evaluate(board, across(0, 0, 'ДОМ')).ok);
    check('a gap is refused', !evaluate(board, [{ cell: 9 * SIZE + 1, letter: 'А' }, { cell: 9 * SIZE + 3, letter: 'Б' }]).ok);
    check('the bingo is worth extra', BINGO > 0 && CENTER === 60);
}
{
    let ctx = createContext({ random: seeded(5) });
    ctx = { ...ctx, racks: { ...ctx.racks, player: ['К', 'О', 'Т', 'К', 'А', 'И', 'Е'] } };
    const unknown = play(ctx, 'player', across(5, 4, 'КОТ'));
    check('a word missing from the dictionary waits for the player\'s say-so', unknown.events[0].type === 'denied' && unknown.events[0].fault === 'unknown');
    const forced = play(ctx, 'player', across(5, 4, 'КОТ'), true);
    check('… and goes with it', forced.context.board[CENTER] !== null && forced.context.racks.player.length === 7 && forced.context.turn === 'bot');
    const good = play(ctx, 'player', across(5, 3, 'КОТКА'));
    check('a dictionary word scores, the rack fills up again', good.context.scores.player > 0 && good.context.racks.player.length === 7 && good.context.bag.length === 86 - 14 - 5);
}
{
    const random = seeded(11);
    let finished = 0;
    let words = 0;
    let hardWins = 0;
    const GAMES = 6;
    for (let g = 0; g < GAMES; g++) {
        // the player's side is played by an easy bot, Георги by a hard one
        let ctx = createContext({ level: 'hard', random });
        let guard = 0;
        while (!ctx.result && guard++ < 200) {
            if (ctx.turn === 'bot') ctx = botPlays(ctx).context;
            else {
                const mirror = { ...ctx, turn: 'bot' as const, level: 'easy', racks: { player: ctx.racks.bot, bot: ctx.racks.player }, scores: { player: ctx.scores.bot, bot: ctx.scores.player } };
                const step = botPlays(mirror).context;
                ctx = { ...step, level: 'hard', turn: step.turn === 'player' ? 'bot' : 'player', racks: { player: step.racks.bot, bot: step.racks.player }, scores: { player: step.scores.bot, bot: step.scores.player }, result: step.result === 'won' ? 'lost' : step.result === 'lost' ? 'won' : step.result };
            }
            words = ctx.board.filter(Boolean).length;
        }
        if (ctx.result) finished++;
        if (ctx.result === 'lost') hardWins++;
    }
    check('games end (racks emptied or scoreless turns)', finished === GAMES, `${finished}/${GAMES}, last board ${words} tiles`);
    check('hard Георги beats an easy player most of the time', hardWins >= GAMES - 1, `${hardWins}/${GAMES}`);
    const t0 = Date.now();
    const ctx = createContext({ random });
    findMoves(ctx.board, ctx.racks.bot);
    check('finding all moves takes well under a second', Date.now() - t0 < 1000, `${Date.now() - t0} ms`);
}
async function machine(): Promise<void> {
    const logic = new WordBoardLogic();
    logic.start({ level: 'medium', botDelay: 0, random: seeded(3) });
    check('the player begins', logic.snapshot?.hasTag('playerTurn') === true);
    logic.send({ type: 'PASS' });
    await sleep(50);
    check('Георги plays (or swaps) and it is the player\'s turn again', logic.snapshot?.hasTag('playerTurn') === true && (logic.snapshot.context.scores.bot > 0 || logic.snapshot.context.scoreless === 2));
    logic.destroy();
}
void machine().then(() => {
    if (failures) {
        console.log(`\n${failures} failed`);
        process.exit(1);
    }
});
