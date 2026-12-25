import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { GomokuLogic } from './GomokuLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'gomoku',
    seats: 2,
    names: ['Георги'],
    logic: () => new GomokuLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost']], marks: ['board', 'turn', 'player'] }),
});
