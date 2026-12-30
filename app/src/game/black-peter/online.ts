import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { BlackPeterLogic } from './BlackPeterLogic';

/** Played by 2 – 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'black-peter',
    seats: 4,
    minSeats: 2,
    names: ['Георги', 'Мария', 'Иван'],
    logic: () => new BlackPeterLogic(),
    turn: turner({ seats: 4, arrays: ['empty', 'hands'], numbers: ['turn', 'donor', 'loser', 'seat', 'from', 'to'] }),
    turns: [{ mine: 'human', theirs: 'bot' }],
    onTurn: (context) => context.turn,
    hide: {
        seen: (context, events) => [
            context.hands[0],
            context.discarded,
            events.flatMap((e) => (e.type === 'dealt' ? [e.hands[0]] : e.type === 'pairsOut' ? [e.cards] : e.type === 'drew' && (e.to === 0 || e.from === 0) ? [e.card] : [])),
        ],
    },
});
