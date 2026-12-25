import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { TicTacToeLogic } from './TicTacToeLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'tic-tac-toe',
    seats: 2,
    names: ['Мира'],
    logic: () => new TicTacToeLogic(),
    turns: [{ mine: 'player', theirs: 'bot' }],
    turn: turner({ seats: 2, words: [['won', 'lost']], marks: ['board', 'turn', 'first', 'mark'] }),
    starter: 'keep',
});
