import { assign, enqueueActions, setup } from 'xstate';
import { bearing, clamp, delta, distance, type Input, type State } from '../../components/expeditions/world';
import { beaches, dockingRange, islands, voyageLimit } from '../../components/expeditions/voyage';
import { GameLogic } from '../base/GameLogic';
import { fresh } from '../expeditions/moves';

type Voyage = State & { auto: boolean; anchored: boolean };
type Event = { type: 'frame'; keys: Input; dt: number } | { type: 'pause' | 'restart' };

export function embark(): Voyage {
    return {
        ...fresh('pirate'),
        x: 0,
        z: 0,
        auto: false,
        anchored: false,
        danger: [],
        items: beaches.map(([x, z]) => ({ kind: 'chest', x, z, homeX: x, homeZ: z, yaw: 0, speed: 0, done: false })),
    };
}

/** Advance a sailing round without mutating snapshots used by the chart or the renderer. */
export function sail(prev: Voyage, input: Input, elapsed: number): Voyage {
    if (prev.phase === 'won' || prev.phase === 'lost' || prev.phase === 'pause') return prev;
    if (prev.phase === 'ready' && !Object.values(input).some(Boolean)) return prev;
    const dt = clamp(elapsed, 0, 0.1);
    const s: Voyage = { ...prev, phase: 'playing', time: prev.time + dt, action: input.act };
    if (s.time >= voyageLimit) return { ...s, phase: 'lost' };
    const goal = s.items[s.goal];
    const d = distance(s, goal);
    const take = input.align && d <= dockingRange;
    if (input.align && !take) {
        s.auto = !s.auto;
        s.anchored = false;
    }
    let throttle = input.forward;
    let turn = input.side + input.turn / Math.max(dt * 2.35, 0.001);
    if (turn || throttle) s.auto = s.anchored = false;
    if (take || (input.act && !prev.action)) {
        s.auto = false;
        s.speed = 0;
        if (d <= dockingRange) {
            s.items = s.items.map(item => (item === goal ? { ...item, done: true } : item));
            s.score++;
            s.until = s.time + 1.4;
            if (s.score === s.items.length) s.phase = 'won';
            else s.goal++;
            return s;
        }
        s.anchored = !s.anchored;
    }
    if (s.auto) {
        const error = delta(bearing(s, goal) - s.yaw);
        turn = error * 2;
        throttle = clamp((d - 3.4) / 6, 0.13, 1) * clamp(1 - Math.abs(error) * 1.6, 0, 1);
        if (d < 4.25) {
            s.auto = false;
            s.speed = throttle = 0;
        }
    }
    s.yaw = delta(s.yaw + clamp(turn, -1, 1) * dt * 1.52);
    s.view += delta(s.yaw - s.view) * (1 - Math.exp(-dt * 5.2));
    s.speed += (clamp(throttle, -0.48, 1) * 5.8 - s.speed) * (1 - Math.exp(-dt * 2.65));
    if (s.anchored) s.speed = 0;
    s.x = clamp(s.x + Math.sin(s.yaw) * s.speed * dt, -102, 74);
    s.z = clamp(s.z - Math.cos(s.yaw) * s.speed * dt, -113, 75);
    for (const [x, z, radius] of islands) {
        const r = Math.hypot(s.x - x, s.z - z);
        if (r >= radius + 1.52) continue;
        const angle = Math.atan2(s.z - z, s.x - x);
        s.x = x + Math.cos(angle) * (radius + 1.52);
        s.z = z + Math.sin(angle) * (radius + 1.52);
    }
    return s;
}

type Treasure = { type: 'treasure'; result: 'win' | 'lose' | 'point' };

/** Emit the sound once on the frame that changes the score or finishes the round. */
function step(previous: Voyage, keys: Input, dt: number): { context: Voyage; events: Treasure[] } {
    const context = sail(previous, keys, dt);
    const events: Treasure[] = [];
    if (context.phase !== previous.phase && (context.phase === 'won' || context.phase === 'lost'))
        events.push({ type: 'treasure', result: context.phase === 'won' ? 'win' : 'lose' });
    else if (context.score > previous.score) events.push({ type: 'treasure', result: 'point' });
    return { context, events };
}

const machine = setup({ types: { context: {} as Voyage, events: {} as Event, emitted: {} as Treasure } }).createMachine({
    id: 'battleship-voyage',
    context: embark,
    on: {
        frame: {
            actions: enqueueActions(({ context, event, enqueue }) => {
                const next = step(context, event.keys, event.dt);
                enqueue.assign(() => next.context);
                for (const announcement of next.events) enqueue.emit(announcement);
            }),
        },
        restart: { actions: assign(() => embark()) },
        pause: {
            actions: assign(({ context }) =>
                context.phase === 'won' || context.phase === 'lost'
                    ? embark()
                    : {
                          ...context,
                          phase: context.phase === 'pause' ? (context.time ? ('playing' as const) : ('ready' as const)) : ('pause' as const),
                      },
            ),
        },
    },
});

/** Owns the voyage only while its full-screen component is mounted. */
export class VoyageLogic extends GameLogic<typeof machine> {
    protected readonly machine = machine;
}
