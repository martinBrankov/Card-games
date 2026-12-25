import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { HeartsLogic } from './HeartsLogic';
import { choosePass } from './bot';
import { passTarget, type PassDirection, type Seat } from './rules';

/** The seats in playing order, the player first. */
const SEATS = ['south', 'west', 'north', 'east'];

/** „You gave … and got …“ from this player's side: what every seat gave is in the event. */
function ownPass({ all, ...event }: any, direction: PassDirection): any {
    const from = SEATS.find((seat) => passTarget(seat as Seat, direction) === 'south')!;
    return { ...event, given: all.south, received: all[from] };
}

/** Played by 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'hearts',
    seats: 4,
    names: ['Георги', 'Иван', 'Мария'],
    logic: () => new HeartsLogic(),
    turn: turner({ seats: 4, words: [SEATS] }),
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    onTurn: (context) => SEATS.indexOf(context.turn),
    solo: {
        tag: 'passing',
        ready: 'PASS',
        merge(context, parts) {
            const cards = SEATS.map((seat, i) => parts[i]?.event.cards ?? choosePass(context.hands[seat], context.rules.passCount));
            const passing = Object.fromEntries(SEATS.map((seat, i) => [seat, i ? cards[i] : null]));
            return { context: { ...context, passing }, event: { type: 'PASS', cards: cards[0] } };
        },
    },
    view: (view) => ({ ...view, events: view.events.map((e) => (e.type === 'passed' ? ownPass(e, view.context.direction) : e)) }),
    hide: {
        seen: (context, events) => [
            context.hands.south,
            context.trick,
            events.flatMap((e) => (e.type === 'passed' ? [e.given, e.received, e.hands.south] : e.type === 'dealt' ? [e.hands.south] : [e])),
        ],
    },
});
