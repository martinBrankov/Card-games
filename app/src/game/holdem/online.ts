import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { HoldemLogic } from './HoldemLogic';

/** Played by 2 – 4 people on the server (`online/`). */
export const online = machineTable({
    id: 'holdem',
    seats: 4,
    minSeats: 2,
    names: ['Георги', 'Иван', 'Елена'],
    logic: () => new HoldemLogic(),
    turn: turner({ seats: 4, arrays: ['empty', 'hole', 'stacks', 'bets', 'committed', 'folded', 'out', 'acted', 'last'], numbers: ['dealer', 'toAct', 'to', 'seat', 'seats'] }),
    input: { rules: { lastOneWins: true } },
    turns: [{ mine: 'playerTurn', theirs: 'botTurn' }],
    onTurn: (context) => context.toAct,
    clean: (event) => (event.type === 'RAISE' && !Number.isFinite(event.to) ? null : event),
    out: (context) => context.stacks.flatMap((chips: number, seat: number) => (chips > 0 ? [] : [seat])),
    view: (view) => ({ ...view, events: view.events.map((e) => (e.type === 'gameOver' ? { ...e, won: view.context.stacks[0] > 0 } : e)) }),
    hide: {
        seen: (context, events) => [
            context.hole[0],
            context.board,
            events.flatMap((e) => (e.type === 'showdown' ? e.seats.map((seat: number) => context.hole[seat]) : e.type === 'dealt' && (e.to === 0 || e.to === 'board') ? [e.card] : [])),
        ],
    },
});
