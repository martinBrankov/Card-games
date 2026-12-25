import { machineTable } from '../online/MachineTable';
import { across, turner } from '../online/turning';
import { XiangqiLogic } from './XiangqiLogic';
import { COLS, ROWS } from './rules';

const far = across(COLS * ROWS);
/** The board from its other end: the pieces change sides. */
const flip = (board: number[]) => [...board].reverse().map((piece) => -piece);

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'xiangqi',
    seats: 2,
    names: ['Георги'],
    logic: () => new XiangqiLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['red', 'black']], keys: { board: flip, captured: (piece) => -piece, from: far, to: far } }),
    turnMs: 90_000,
});
