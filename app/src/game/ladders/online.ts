import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { LaddersLogic } from './LaddersLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'ladders',
    seats: 2,
    names: ['Георги'],
    logic: () => new LaddersLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }, { mine: 'choosing', theirs: 'waiting' }],
    turn: turner({ seats: 2, arrays: ['squares'], numbers: ['turn', 'winner', 'who'] }),
});
