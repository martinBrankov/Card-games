/** Camera coordinates use one board width as the unit. Enemy at y=0, home below it. */
export const HOME = 1.24;
type Point = { x: number; y: number };
export type Move = {
    kind: 'start' | 'out' | 'in';
    from: Point | null;
    slot: number | null;
    to: Point;
    time: number;
    landed: boolean;
    hit: boolean;
};
// Seconds. Keep each view still long enough to read before the next action.
const focus = 1.1;
const ready = 1;
const observe = 1.2;
const pullBack = 0.85;
const overview = 0.4;
const returnPan = 1;
export const launch = (_m: Move) => focus + ready;
export const flight = (m: Move) => m.kind === 'in' ? 1.25 : 1.6;
export const impact = (m: Move) => launch(m) + flight(m);
export const returnStart = (m: Move) => impact(m) + observe + pullBack + overview;
export const returnProgress = (m: Move) => smooth((m.time - returnStart(m)) / returnPan);
export const duration = (m: Move) => m.kind === 'start' ? 1 : returnStart(m) + (m.kind === 'in' ? returnPan : 0);
export const smooth = (v: number) => {
    const t = Math.max(0, Math.min(1, v));
    return t * t * (3 - 2 * t);
};
const enemy = { x: 0, y: 0, zoom: 1 };
const home = { x: 0, y: HOME, zoom: 1 };
function mix(a: typeof home, b: typeof home, t: number) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, zoom: a.zoom + (b.zoom - a.zoom) * t };
}

export function camera(m: Move, over: boolean) {
    if (m.kind === 'start') return mix(home, enemy, smooth(m.time / duration(m)));
    const incoming = m.kind === 'in';
    const start = m.from ? { ...m.from, zoom: 1.5 } : home;
    const finish = { ...m.to, zoom: 1.65 };
    const t = (m.time - launch(m)) / flight(m);
    if (t < 0) {
        const u = smooth(m.time / focus);
        const pose = mix(enemy, start, u);
        pose.zoom -= 0.12 * Math.sin(Math.PI * u);
        return pose;
    }
    if (t < 1) {
        if (incoming) return mix(home, finish, smooth(t));
        // Ease the camera independently of the shell. Both pan and lift settle at each end.
        const pose = mix(start, finish, smooth(t));
        const lift = Math.sin(Math.PI * t) ** 2;
        pose.zoom += (0.92 - pose.zoom) * lift;
        pose.y -= 0.11 * lift;
        return pose;
    }
    const age = m.time - impact(m);
    const rest = incoming ? home : enemy;
    const pose = mix(finish, rest, smooth((age - observe) / pullBack));
    if (m.hit && age < 0.22) pose.x += 0.004 * Math.sin(age * 56) * (1 - age / 0.22);
    return incoming && !over ? mix(pose, enemy, returnProgress(m)) : pose;
}
