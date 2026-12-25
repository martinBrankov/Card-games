import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { ConnectFourLogic } from './ConnectFourLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'connect-four',
    seats: 2,
    names: ['Георги'],
    logic: () => new ConnectFourLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost']], marks: ['board', 'turn', 'first', 'disc'] }),
    starter: 'keep',
});
