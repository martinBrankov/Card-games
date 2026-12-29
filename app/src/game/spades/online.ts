import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { SpadesLogic } from './SpadesLogic';

/** The seats in playing order, the player first. */
const SEATS = ['south', 'west', 'north', 'east'];

/** Played by 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'spades',
    seats: 4,
    teams: true,
    names: ['Георги', 'Иван', 'Мария'],
    logic: () => new SpadesLogic(),
    turn: turner({ seats: 4, words: [SEATS, ['us', 'them']] }),
    turns: [
        { mine: 'playerBid', theirs: 'botBid' },
        { mine: 'playerTurn', theirs: 'botTurn' },
    ],
    onTurn: (context) => SEATS.indexOf(context.turn),
    clean: (event) => (event.type === 'BID' && !Number.isInteger(event.tricks) ? null : event),
    hide: { seen: (context, events) => [context.hands.south, context.trick, events.map((e) => (e.type === 'dealt' ? e.hands.south : e))] },
});
