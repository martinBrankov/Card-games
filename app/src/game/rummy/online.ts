import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { RummyLogic } from './RummyLogic';

/** Played by two people on the server (`online/`). */
export const online = machineTable({
    id: 'rummy',
    seats: 2,
    names: ['Георги'],
    logic: () => new RummyLogic(),
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    turn: turner({ seats: 2, words: [['you', 'georgi']] }),
    hide: {
        seen: (context, events) => [
            context.hands.you,
            context.discard,
            context.result && context.hands,
            events.flatMap((e) => (e.type === 'dealt' ? [e.top, e.hands.you] : e.type === 'handScored' || e.type === 'discarded' ? [e] : e.type === 'drew' && (e.seat === 'you' || e.from === 'discard') ? [e.card] : [])),
        ],
    },
});
