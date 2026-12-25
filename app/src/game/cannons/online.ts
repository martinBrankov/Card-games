import { machineTable } from '../online/MachineTable';
import { turner } from '../online/turning';
import { CannonsLogic } from './CannonsLogic';
import { FIELD, botShot, impactOf, type CannonState, type Shot } from './battlefield';

const shot = (s: Shot | undefined): Shot | undefined => s && { angle: Math.PI - s.angle, power: s.power };
const cannon = (c: CannonState): CannonState => ({ ...c, x: FIELD.width - c.x, lean: -c.lean });
const swap = <T>([a, b]: T[]): T[] => [b, a];

/**
 * Played by two people on the server (`online/`). Everybody stands on the left on their own screen: the battlefield of
 * the second player is the same one in a mirror.
 */
export const online = machineTable({
    id: 'cannons',
    seats: 2,
    names: [['ГЕОРГИ', 'Георги']],
    logic: () => new CannonsLogic(),
    input: (random) => ({ mode: 'medium', seed: 1 + Math.floor(random() * 2 ** 31) }),
    turns: [],
    who: (context, state) => (state === 'aiming' ? context.turn : null),
    turn: turner({
        seats: 2,
        numbers: ['turn', 'winner'],
        keys: {
            ground: (g) => ({ top: [...g.top].reverse(), burnt: [...g.burnt].reverse() }),
            cannons: (list: CannonState[]) => swap(list.map(cannon)),
            aims: (list: Shot[]) => swap(list.map((s) => shot(s)!)),
            fired: shot,
            shot,
            wind: (w: number) => -w,
            damage: (d: number[]) => swap(d),
            impact: (i) => ({ ...i, at: { x: FIELD.width - i.at.x, y: i.at.y }, hit: i.hit === null ? null : 1 - i.hit }),
        },
    }),
    fresh: true,
    clean(event) {
        if (event.type === 'AIM') {
            const { angle, power } = event.shot ?? {};
            return Number.isFinite(angle) && Number.isFinite(power) ? { type: 'AIM', shot: { angle: Math.max(0, Math.min(Math.PI, angle)), power } } : null;
        }
        if (event.type === 'MOVE') return { type: 'MOVE', dir: event.dir < 0 ? -1 : 1 };
        return event.type === 'FIRE' ? { type: 'FIRE' } : null;
    },
    drive(context, state, { bot, random }) {
        const { ground, cannons, wind, turn, shots } = context;
        if (state === 'aiming' && bot)
            return { ms: 1500, event: () => [{ type: 'AIM', shot: botShot(ground, cannons, turn, wind, 'medium', Math.floor(shots / 2), random) }, { type: 'FIRE' }] };
        if (state === 'flying') {
            const impact = impactOf(ground, cannons, turn, context.fired, wind);
            return { ms: impact.time * 1000, event: () => ({ type: 'LANDED', impact }) };
        }
        return state === 'settling' ? { ms: 900, event: () => ({ type: 'READY' }) } : null;
    },
    view(view) {
        const seen = { ...view, context: { ...view.context, seed: 0 } };
        if (view.events.some((e) => e.type === 'fired')) return { ...seen, until: 'LANDED', hold: 15_000 };
        return view.events.some((e) => e.type === 'blast') && view.context.winner === null ? { ...seen, until: 'READY' } : seen;
    },
});
