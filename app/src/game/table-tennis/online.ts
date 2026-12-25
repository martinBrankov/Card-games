import { arcadeTable } from '../online/ArcadeTable';
import { turner } from '../online/turning';
import { advance, aimAt, createContext, facing, rivalServes, serve, turned } from './moves';
import type { TableTennisContext } from './types';

const LEVEL = 'medium';
const words = turner({ seats: 2, words: [['player', 'bot']], keys: { score: ([a, b]: number[]) => [b, a] } });

/** Played by two people on the server (`online/`), in real time. */
export const online = arcadeTable<TableTennisContext>({
    id: 'table-tennis',
    names: [['ПЕТЬО', 'Петьо']],
    create: (random) => createContext({ level: LEVEL, seed: 1 + Math.floor(random() * 2 ** 31) }),
    turn: turned,
    turnEvents: (events) => words(events, 1),
    input(context, event, side) {
        if (event.type === 'SERVE') {
            const { context: state, events } = side === 0 ? serve(context) : rivalServes(context);
            return { state, events };
        }
        if (event.type !== 'AIM' || !Number.isFinite(event.x) || !Number.isFinite(event.y)) return { state: context, events: [] };
        if (side === 0) return { state: aimAt(context, event.x, event.y).context, events: [] };
        return { state: { ...context, rival: facing(aimAt(context, event.x, event.y).context.target) }, events: [] };
    },
    tick(context, dt, rival) {
        const { context: state, events } = advance({ ...context, rival: rival ? context.rival ?? { x: context.bot.x, y: context.bot.y } : null }, dt);
        return { state, events };
    },
    view(state, other) {
        const context = other ? turned(state) : state;
        return { state: context.winner === null ? 'playing' : context.winner === 'player' ? 'won' : 'lost', context: { ...context, seed: 1 } };
    },
    over: (context) => context.winner !== null,
    waitsFor: (context) => (!context.waiting ? null : context.server === 'player' ? 0 : context.rival ? 1 : null),
    serveFor(context, side) {
        const { context: state, events } = side === 0 ? serve(context) : rivalServes(context);
        return { state, events };
    },
    loud: ['point', 'over'],
});
