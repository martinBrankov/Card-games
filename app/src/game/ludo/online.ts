import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { LudoLogic } from './LudoLogic';

/** Played by 2 – 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'ludo',
    seats: 4,
    minSeats: 2,
    names: ['Георги', 'Иван', 'Елена'],
    logic: () => new LudoLogic(),
    turn: turner({ seats: 4, arrays: ['empty', 'pieces'], numbers: ['turn', 'winner', 'player'] }),
    turns: [
        { mine: 'playerMove', theirs: 'botMove' },
        { mine: 'playerRoll', theirs: 'botRoll' },
    ],
    onTurn: (context) => context.turn,
});
