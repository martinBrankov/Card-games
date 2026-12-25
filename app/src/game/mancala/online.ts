import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { MancalaLogic } from './MancalaLogic';

/** A side of the board: six pits and a store. */
const SIDE = 7;
const around = (board: number[]) => [...board.slice(SIDE), ...board.slice(0, SIDE)];

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'mancala',
    seats: 2,
    names: ['Георги'],
    logic: () => new MancalaLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['you', 'bot']], marks: ['turn', 'player'], keys: { board: around, frames: (frames) => frames.map(around), pit: (pit) => (pit + SIDE) % (2 * SIDE) } }),
});
