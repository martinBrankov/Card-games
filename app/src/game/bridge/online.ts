import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { BridgeLogic } from './BridgeLogic';
import { callerAfter, controllerOf, dummyOf } from './rules';

/** The seats in playing order, the player first. */
const SEATS = ['south', 'west', 'north', 'east'];

/** Played by 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'bridge',
    seats: 4,
    names: ['Георги', 'Иван', 'Елена'],
    logic: () => new BridgeLogic(),
    turn: turner({ seats: 4, words: [SEATS, ['ns', 'ew']], keys: { total: (total, by) => (by % 2 ? -total : total) } }),
    turns: [
        { mine: 'playerCall', theirs: 'botCall' },
        { mine: 'playerMove', theirs: 'botMove' },
    ],
    // the declarer plays the dummy's cards too
    onTurn: (context, state) => SEATS.indexOf(state === 'botCall' ? callerAfter(context.dealer, context.calls) : controllerOf(context.contract, context.turn)),
    over: ['handOver'],
    turnMs: 90_000,
    hide: {
        seen: (context, events) => [
            context.hands.south,
            context.dummyShown && context.hands[dummyOf(context.contract)],
            context.trick,
            context.played,
            events.filter((e) => ['dummyShown', 'cardPlayed', 'trickTaken'].includes(e.type)),
        ],
    },
});
