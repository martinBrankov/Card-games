import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { ReversiLogic } from './ReversiLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'reversi',
    seats: 2,
    names: ['Георги'],
    logic: () => new ReversiLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['black', 'white']], marks: ['board', 'turn', 'player'] }),
});
