import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { SvaraLogic } from './SvaraLogic';

/** The seats in playing order, the player first. */
const SEATS = ['you', 'georgi', 'maria'];

/** Played by 2 or 3 people on the server (`online/`). */
export const online = machineTable({
    id: 'svara',
    seats: 3,
    minSeats: 2,
    names: ['Георги', 'Мария'],
    logic: () => new SvaraLogic(),
    turn: turner({ seats: 3, words: [SEATS], arrays: ['empty'] }),
    turns: [{ mine: 'playerBets', theirs: 'botTurn' }],
    onTurn: (context) => SEATS.indexOf(context.pending[0]),
    out: (context) => SEATS.flatMap((seat, i) => (context.inGame.includes(seat) ? [] : [i])),
    hide: {
        seen: (context, events) => [
            context.hands.you,
            context.result?.shown,
            events.flatMap((e) => (e.type === 'handStarted' ? [e.hands.you] : e.type === 'handSettled' ? [e.result.shown] : [])),
        ],
    },
});
