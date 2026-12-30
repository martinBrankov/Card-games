import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { PokerLogic } from './PokerLogic';

/** The seats in playing order, the player first. */
const SEATS = ['you', 'georgi', 'elena'];

/** Played by 2 or 3 people on the server (`online/`). */
export const online = machineTable({
    id: 'poker',
    seats: 3,
    minSeats: 2,
    names: ['Георги', 'Елена'],
    logic: () => new PokerLogic(),
    turn: turner({ seats: 3, words: [SEATS], arrays: ['empty'] }),
    turns: [
        { mine: 'playerDraws', theirs: 'botTurn', when: (context) => context.stage === 'draw' },
        { mine: 'playerBets', theirs: 'botTurn' },
    ],
    onTurn: (context) => SEATS.indexOf(context.pending[0]),
    out: (context) => SEATS.flatMap((seat, i) => (context.inGame.includes(seat) ? [] : [i])),
    hide: {
        seen: (context, events) => [
            context.hands.you,
            context.result?.shown,
            events.flatMap((e) => (e.type === 'handStarted' ? [e.hands.you] : e.type === 'handSettled' ? [e.result.shown] : e.type === 'drawn' && e.seat === 'you' ? [e.hand] : [])),
        ],
    },
});
