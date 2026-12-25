import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { DotsLogic } from './DotsLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'dots',
    seats: 2,
    names: ['Георги'],
    logic: () => new DotsLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['you', 'bot']], marks: ['lines', 'boxes', 'turn', 'player'] }),
});
