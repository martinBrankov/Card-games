import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { ThreeFiveEightLogic } from './ThreeFiveEightLogic';

/** The seats in playing order, the player first. */
const SEATS = ['south', 'east', 'west'];
const mySwap = (swap: { from: string; to: string } | null) => swap?.from === 'south' || swap?.to === 'south';

/** Played by 3 people on the server (`online/`). */
export const online = machineTable({
    id: '358',
    seats: 3,
    names: ['Елена', 'Георги'],
    logic: () => new ThreeFiveEightLogic(),
    turn: turner({ seats: 3, words: [SEATS] }),
    input: { rules: { everybodyConfirms: true } },
    turns: [
        { mine: 'playerGives', theirs: 'botGives' },
        { mine: 'playerTrump', theirs: 'botTrump' },
        { mine: 'playerDiscards', theirs: 'botDiscards' },
        { mine: 'playerMove', theirs: 'botMove' },
    ],
    onTurn: (context, state) => SEATS.indexOf(state === 'botGives' ? context.exchanges[0].from : state === 'botMove' ? context.turn : context.dealer),
    // both sides of a swap look at their cards first
    confirm: { state: 'playerConfirms', event: 'CONFIRM', seats: (context) => [SEATS.indexOf(context.lastSwap.from), SEATS.indexOf(context.lastSwap.to)] },
    view(view) {
        if (!view.context.awaitingConfirm || (mySwap(view.context.lastSwap) && !view.waiting)) return view;
        return { ...view, state: { hand: 'botGives' }, context: { ...view.context, awaitingConfirm: false } };
    },
    hide: {
        seen: (context, events) => [
            context.hands.south,
            context.trick,
            mySwap(context.lastSwap) && context.lastSwap,
            events.flatMap((e) => (e.type === 'swapped' ? (mySwap(e.swap) ? [e.swap] : []) : ['kittyTaken', 'discarded'].includes(e.type) ? (e.seat === 'south' ? [e.cards] : []) : ['cardPlayed', 'trickTaken'].includes(e.type) ? [e] : [])),
        ],
    },
});
