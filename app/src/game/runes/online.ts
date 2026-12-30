import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { RunesLogic } from './RunesLogic';

/** Played by 2 – 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'runes',
    seats: 4,
    minSeats: 2,
    names: ['Георги', 'Мария', 'Иван'],
    logic: () => new RunesLogic(),
    turn: turner({ seats: 4, arrays: ['empty', 'hands'], numbers: ['turn', 'winner', 'seat'] }),
    turns: [
        { mine: 'echo', theirs: 'bot', when: (context) => context.echo !== null },
        { mine: 'human', theirs: 'bot' },
    ],
    onTurn: (context) => context.turn,
    over: ['roundOver'],
    clean: (event) => ({ ...event, seat: 0 }),
    hide: {
        key: (value) => (typeof value.id === 'string' && typeof value.symbol === 'string' ? value.id : null),
        seen: (context, events) => [
            context.hands[0],
            context.discard,
            context.winner !== null && context.hands,
            events.flatMap((e) => (e.type === 'dealt' ? [e.hands[0], e.top] : e.type === 'played' || (e.type === 'drew' && e.seat === 0) ? [e.card] : [])),
        ],
    },
});
