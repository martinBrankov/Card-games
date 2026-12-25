import { machineTable } from '../online/MachineTable';
import { across, turner } from '../online/turning';
import { ShogiLogic } from './ShogiLogic';
import { SIZE } from './rules';

const far = across(SIZE * SIZE);
/** The board from its other end: the pieces change sides. */
const flip = (board: number[]) => [...board].reverse().map((piece) => -piece);

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'shogi',
    seats: 2,
    names: ['Георги'],
    logic: () => new ShogiLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['sente', 'gote']], keys: { board: flip, captured: (piece) => -piece, from: far, to: far } }),
    turnMs: 90_000,
});
