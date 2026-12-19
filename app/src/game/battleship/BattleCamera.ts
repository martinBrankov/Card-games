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
const focus = 1.4;
const ready = 1;
const observe = 1.2;
const pullBack = 1.05;
const overview = 0.4;
const returnPan = 1.35;
export const launch = (_m: Move) => focus + ready;
export const flight = (m: Move) => m.kind === 'in' ? 1.4 : 1.85;
export const impact = (m: Move) => launch(m) + flight(m);
export const returnStart = (m: Move) => impact(m) + observe + pullBack + overview;
export const returnProgress = (m: Move) => smooth((m.time - returnStart(m)) / returnPan);
export const duration = (m: Move) => m.kind === 'start' ? returnPan : returnStart(m) + (m.kind === 'in' ? returnPan : 0);
// Integrate a smooth velocity ramp at each end. Acceleration also reaches zero
// at holds, while the central third travels at a steady speed.
export function smooth(v: number): number {
    const t = Math.max(0, Math.min(1, v));
    const ramp = 1 / 3;
    const edge = Math.min(t, 1 - t);
    const u = edge / ramp;
    const distance = edge < ramp ? ramp * u ** 3 * (1 - 0.5 * u) : edge - ramp / 2;
    const progress = distance / (1 - ramp);
    return t < 0.5 ? progress : 1 - progress;
}
export const focusProgress = (m: Move) => smooth(m.time / focus);
const enemy = { x: 0, y: 0, zoom: 1 };
const home = { x: 0, y: HOME, zoom: 1 };
function mix(a: typeof home, b: typeof home, t: number) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, zoom: a.zoom + (b.zoom - a.zoom) * t };
}

export function camera(m: Move, over: boolean) {
    if (m.kind === 'start') return mix(home, enemy, smooth(m.time / duration(m)));
    const incoming = m.kind === 'in';
    const start = m.from ? { ...m.from, zoom: 1.18 } : home;
    const finish = { ...m.to, zoom: 1.22 };
    const t = (m.time - launch(m)) / flight(m);
    if (t < 0) return mix(enemy, start, focusProgress(m));
    if (t < 1) {
        if (incoming) return mix(home, finish, smooth(t));
        // Ease the camera independently of the shell. Both pan and lift settle at each end.
        const u = smooth(t);
        const pose = mix(start, finish, u);
        const lift = 4 * u * (1 - u);
        pose.zoom += (1 - pose.zoom) * lift;
        pose.y -= 0.065 * lift;
        return pose;
    }
    const age = m.time - impact(m);
    const rest = incoming ? home : enemy;
    const pose = mix(finish, rest, smooth((age - observe) / pullBack));
    return incoming && !over ? mix(pose, enemy, returnProgress(m)) : pose;
}
