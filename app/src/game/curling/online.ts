import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { CurlingLogic } from './CurlingLogic';
import { botThrow } from './bot';
import { runThrow } from './sheet';

/** The latest a sweep may come after the frame it belongs to, s. */
const LATE_S = 0.4;

/**
 * Played by two people on the server (`online/`): the stone slides on both screens and on the server at the same time,
 * with the sweeping of whoever threw it.
 */
export const online = machineTable({
    id: 'curling',
    seats: 2,
    names: [['Ботът', 'бота', 'БОТ', 'бот']],
    logic: () => new CurlingLogic(),
    input: (random) => ({ level: 'medium', seed: 1 + Math.floor(random() * 2 ** 31) }),
    turns: [],
    who: (context) => (context.winner ? null : context.turn === 'player' ? 0 : 1),
    turn: turner({ seats: 2, words: [['player', 'bot'], ['won', 'lost']], keys: { ends: (ends: [number, number][]) => ends.map(([a, b]) => [b, a]) } }),
    over: ['won', 'lost'],
    fresh: true,
    clean(event) {
        if (event.type === 'SWEEP') return Number.isInteger(event.frame) && event.frame >= 0 ? { type: 'SWEEP', on: event.on === true, frame: event.frame } : null;
        const { angle, speed, turn } = event.type === 'THROW' ? event.throw ?? {} : ({} as any);
        if (!Number.isFinite(angle) || !Number.isFinite(speed)) return null;
        return { type: 'THROW', throw: { angle: Math.max(-0.35, Math.min(0.35, angle)), speed: Math.max(160, Math.min(330, speed)), turn: turn < 0 ? -1 : 1 }, at: Date.now() };
    },
    drive(context, _state, { bot, random, pace }) {
        const { moving, stones, turn } = context;
        if (moving) {
            const end = runThrow(stones, turn, moving);
            const sweeping = moving.sweeps.at(-1)?.on;
            return { ms: (end.seconds + (sweeping ? LATE_S : 0.1)) * 1000 - (Date.now() - moving.at) / pace, event: () => ({ type: 'THROWN', stones: end.stones }) };
        }
        if (!bot || context.winner) return null;
        return { ms: 1000, event: () => ({ type: 'THROW', throw: context.plan ?? botThrow(stones, context.level, 1 + Math.floor(random() * 2 ** 31)).throw, at: Date.now() }) };
    },
    view(view) {
        const seen = { ...view, events: view.events.filter((e) => e.type !== 'aim'), context: { ...view.context, seed: 0, plan: null } };
        if (view.events.some((e) => e.type === 'thrown')) return { ...seen, until: 'THROWN', hold: 30_000 };
        return view.context.moving ? { ...seen, pass: true } : seen;
    },
});
