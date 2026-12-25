import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { PenaltiesLogic } from './PenaltiesLogic';
import { dive, plan, struck } from './moves';
import { GOAL } from './rules';

/** The run-up before the kick, how long a result is read, and how long a keeper is waited for, ms. */
const RUN_UP_MS = 900;
const RESULT_MS = 2300;
const KEEPER_MS = 7000;

const turn = turner({ seats: 2, words: [['player', 'bot'], ['won', 'lost'], ['shoot', 'keep']] });
const ended = (context: any) => (context.winner === null ? undefined : context.winner === 'player' ? 'won' : 'lost');
const between = (value: unknown, low: number, high: number) => (Number.isFinite(value) ? Math.max(low, Math.min(high, value as number)) : low);

/**
 * Played by two people on the server (`online/`): one kicks, the other dives. The kick goes to the keeper's screen
 * first; both see how it ended after the keeper has answered.
 */
export const online = machineTable({
    id: 'penalties',
    seats: 2,
    names: [['НИКИ', 'Ники']],
    logic: () => new PenaltiesLogic(),
    input: (random) => ({ level: 'medium', seed: 1 + Math.floor(random() * 2 ** 31) }),
    turns: [],
    who(context) {
        if (context.winner || context.shown) return null;
        // the one with the ball, then – a kick is on its way – the keeper
        return (context.turn === 'shoot') === !context.plan ? 0 : 1;
    },
    turn,
    over: ['won', 'lost'],
    fresh: true,
    clean(event) {
        if (event.type === 'SHOOT') return { type: 'SHOOT', x: between(event.x, -GOAL.half - 3, GOAL.half + 3), y: between(event.y, 0, GOAL.height + 3), power: between(event.power, 0, 1) };
        if (event.type === 'DIVE') return { type: 'DIVE', x: between(event.x, -GOAL.half - 1, GOAL.half + 1), y: between(event.y, 0, GOAL.height + 1), start: between(event.start, 0, 5) };
        return event.type === 'NO_DIVE' ? { type: 'NO_DIVE' } : null;
    },
    intercept(context, event) {
        if (event.type !== 'SHOOT') return null;
        const { ball, flight } = struck(event.x, event.y, event.power, Math.random(), Math.random());
        const side = ball.x < 0 ? -1 : 1;
        const lean = Math.random() < 0.6 ? side : -side;
        return { context: { ...context, plan: { ball, flight, lean } }, events: [{ type: 'kicked' }] };
    },
    drive(context, _state, { bot, rival, random }) {
        if (context.winner) return null;
        if (context.shown) {
            const ms = RESULT_MS + (context.plan?.flight ?? 0.6) * 1000;
            if (!rival) return { ms, event: () => ({ type: 'NEXT' }) };
            return { ms, put: () => ({ context: { ...context, turn: context.turn === 'shoot' ? 'keep' : 'shoot', shown: false, plan: null }, events: [] }) };
        }
        const kicked = context.plan !== null;
        if (!kicked) {
            if (!bot) return null;
            // the machine stands beside the bot that kicks
            return { ms: 700, put: () => ({ context: { ...context, ...plan({ ...context, turn: 'keep' }) }, events: [{ type: 'kicked' }] }) };
        }
        if (!bot) return { ms: KEEPER_MS, event: () => ({ type: 'NO_DIVE' }) };
        // the keeper left or is a bot: it guesses a side
        return {
            ms: RUN_UP_MS,
            put() {
                const step = dive(turn(context, 1), (random() < 0.5 ? -1 : 1) * (1 + random() * 2.2), 0.4 + random() * 1.6, 0.25);
                const after = turn(step.context, 1);
                return { context: after, events: turn(step.events, 1), state: ended(after) };
            },
        };
    },
    view(view) {
        const { plan: kick, turn: mine } = view.context;
        // the kicker does not hear about the keeper's side; the keeper sees the run-up
        const events = view.events.flatMap((e) => (e.type === 'kicked' || e.type === 'aim' ? (mine === 'keep' && kick && e.type === 'kicked' ? [{ type: 'aim', plan: kick }] : e.type === 'aim' ? [e] : []) : [e]));
        const seen = { ...view, events, context: { ...view.context, seed: 0, plan: mine === 'keep' ? kick : null } };
        return events.some((e) => e.type === 'kick') && view.context.winner === null ? { ...seen, until: 'NEXT' } : seen;
    },
});
