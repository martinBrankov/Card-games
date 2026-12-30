import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { MacaoLogic } from './MacaoLogic';

/** The seats in playing order, the player first. */
const SEATS = ['south', 'west', 'north', 'east'];

/** Played by 2 – 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'macao',
    seats: 4,
    minSeats: 2,
    names: ['Георги', 'Иван', 'Мария'],
    logic: () => new MacaoLogic(),
    turn: turner({ seats: 4, words: [SEATS], arrays: ['empty'] }),
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    onTurn: (context) => SEATS.indexOf(context.table.turn),
    over: ['roundOver'],
    hide: { seen: (context, events) => [context.table.hands.south, context.table.pile, events], named: ['choice'] },
});
