import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { GoLogic } from './GoLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'go',
    seats: 2,
    names: ['Георги'],
    logic: () => new GoLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost'], ['black', 'white']], marks: ['board', 'ko', 'owner', 'turn', 'passed', 'player', 'first'] }),
    turnMs: 90_000,
});
