/** „Релси“: the pieces join the right sides, puzzles are made the same from a seed, never start solved, and the fewest taps solve them; the machine runs a puzzle to the end. Run with `node tools/check/logic.mjs rails`. */
import { across, alongTrack } from '../../../src/game/rails/trackPath';
import { RailsLogic } from '../../../src/game/rails/RailsLogic';
import { arrived, createContext, openPuzzle, starsFor, turn } from '../../../src/game/rails/moves';
import { MODES, links, makePuzzle, through, trace, turnTile, turnsNeeded, type Board, type Tile } from '../../../src/game/rails/rules';

let failures = 0;
const check = (name: string, ok: boolean, info = '') => {
    if (!ok) failures++;
    console.log(`${ok ? '✓' : '✗'} ${name} ${info}`);
};

check('train and gold follow the circular bend', across(0, 1).every(({ x, y }) =>
    Math.abs(Math.hypot(1 - x, y) - 0.5) < 1e-8));

const route = [{ x: 1, y: 0 }, { x: 1, y: 2 }, { x: 3, y: 2 }];
check('wagons wait at the station and follow the engine by distance',
    alongTrack(route, -1).y === 0 && alongTrack(route, 1.5).y === 1.5 &&
    alongTrack(route, 2.5).x === 1.5 && alongTrack(route, 5).x === 3);

const edges = [{ x: 0.5, y: 0 }, { x: 1, y: 0.5 }, { x: 0.5, y: 1 }, { x: 0, y: 0.5 }];
for (const from of [0, 1, 2, 3] as const) {
    for (const to of [0, 1, 2, 3] as const) {
        if (from === to) continue;
        const path = across(from, to);
        check(`gold and train path ${from} to ${to} meets tile edges in either direction`,
            JSON.stringify([path[0], path[path.length - 1]]) === JSON.stringify([edges[from], edges[to]]) &&
            JSON.stringify(path) === JSON.stringify(across(to, from).reverse()));
    }
}

const t = (kind: Tile['kind'], turn = 0): Tile => ({ kind, turn, locked: false });
check('a straight joins north–south, turned once east–west', JSON.stringify(links(t('straight'))) === '[[0,2]]' && through(t('straight', 1), 3) === 1);
check('a curve joins north–east, turned twice south–west', through(t('curve'), 0) === 1 && through(t('curve', 2), 3) === 2 && through(t('curve', 2), 0) === null);
check('a crossing carries both ways', through(t('cross'), 3) === 1 && through(t('cross'), 0) === 2);

{
    const board: Board = { width: 1, height: 2, tiles: [t('straight', 1), t('straight')], start: 0, end: 0 };
    check('a broken track does not reach the end', !trace(board).done);
    const fixed = turnTile(board, 0, 0);
    check('turning the piece joins it: the train gets through', trace(fixed).done && trace(fixed).legs.length === 2);
    check('rocks and locked pieces do not turn', turnTile({ ...board, tiles: [{ ...t('straight'), locked: true }, t('rock')] }, 0, 0).tiles[0].turn === 0);
}

for (const [m, mode] of MODES.entries()) {
    let ok = 0;
    let parOk = 0;
    for (let seed = 1; seed <= 40; seed++) {
        const a = makePuzzle(mode, seed);
        const b = makePuzzle(mode, seed);
        if (JSON.stringify(a) === JSON.stringify(b) && !trace(a.board).done) ok++;
        // solve with the fewest taps: turn every tile of its track as many times as it needs
        let board = a.board;
        let taps = 0;
        a.track.forEach((leg, i) => {
            const n = turnsNeeded(board.tiles[leg.y * board.width + leg.x], a.want[i]);
            for (let k = 0; k < n; k++) board = turnTile(board, leg.x, leg.y);
            taps += n;
        });
        if (taps !== a.par) continue;
        const { legs, done } = trace(board);
        const first = legs[0], last = legs[legs.length - 1];
        if (done && first.from === 0 && first.y === 0 && first.x === board.start &&
            last.to === 2 && last.y === mode.height - 1 && last.x === board.end) parOk++;
    }
    check(`mode ${m + 1}: 40 puzzles the same from their seed, none solved at the start`, ok === 40);
    check(`mode ${m + 1}: every one is solved by turning its track's tiles (in exactly its fewest taps)`, parOk === 40, `${parOk} / 40`);
}

{
    const tile = { kind: 'curve' as const, turn: 1, locked: false };
    check('taps needed: a curve 3 turns away, a straight at most 1', turnsNeeded(tile, { ...tile, turn: 0 }) === 3 && turnsNeeded({ ...tile, kind: 'straight', turn: 1 }, { ...tile, kind: 'straight', turn: 2 }) === 1);
    check('stars: par + 2 → 3, + 6 → 2, more → 1', starsFor(7, 5) === 3 && starsFor(11, 5) === 2 && starsFor(12, 5) === 1);
}

{
    // the machine: tap the track's tiles until joined, the train arrives, the next puzzle
    const logic = new RailsLogic();
    const won: number[] = [];
    logic.on$('won').subscribe((e) => won.push(e.stars));
    logic.start({ mode: 0 });
    const start = logic.snapshot!.context;
    start.track.forEach((leg, i) => {
        const n = turnsNeeded(logic.snapshot!.context.board.tiles[leg.y * start.board.width + leg.x], start.want[i]);
        for (let k = 0; k < n; k++) logic.send({ type: 'TURN', x: leg.x, y: leg.y });
    });
    check('joining the track sends the train (riding)', !!logic.snapshot?.hasTag('riding'));
    logic.send({ type: 'ARRIVED' });
    check('…it arrives: won, the puzzle counts as solved', won.length === 1 && logic.snapshot?.context.solved[0] === 1);
    logic.send({ type: 'NEXT' });
    check('…the next puzzle is number 2', logic.snapshot?.context.number === 2 && !!logic.snapshot?.hasTag('turning'));
    logic.destroy();
    const ctx = createContext({ mode: 1, solved: [0, 4, 0] });
    check('a mode opens at the puzzle after the solved ones', ctx.number === 5 && openPuzzle(1, 5, ctx.solved).context.mode === 1);
    check('a tap on grass does nothing (no move counted)', turn({ ...ctx, board: { ...ctx.board, tiles: ctx.board.tiles.map(() => t('grass')) } }, 0, 0).events.length === 0);
    check('arriving keeps the best solved number', arrived({ ...ctx, number: 3 }).context.solved[1] === 4);
}

console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
