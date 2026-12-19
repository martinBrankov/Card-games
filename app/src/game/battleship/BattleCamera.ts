/** Camera coordinates use one board width as the unit. Enemy at y=0, home below it. */
export const HOME = 1.24;
type Point = { x: number; y: number };
export type Move = {
    kind: 'start' | 'out' | 'in';
    from: Point | null;
    to: Point;
    time: number;
    landed: boolean;
    hit: boolean;
};
// Seconds. Keep each view still long enough to read before the next action.
const focus = 0.9;
const ready = 1;
const observe = 1.2;
const pullBack = 0.65;
const overview = 0.4;
const returnPan = 0.75;
export const launch = (_m: Move) => focus + ready;
export const flight = (m: Move) => m.kind === 'in' ? 1.25 : 1.6;
export const impact = (m: Move) => launch(m) + flight(m);
export const returnStart = (m: Move) => impact(m) + observe + pullBack + overview;
export const returnProgress = (m: Move) => smooth((m.time - returnStart(m)) / returnPan);
export const duration = (m: Move) => m.kind === 'start' ? 0.7 : returnStart(m) + (m.kind === 'in' ? returnPan : 0);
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
    const start = m.from ? { ...m.from, zoom: 2.16 } : home;
    const finish = { ...m.to, zoom: 2.65 };
    const t = (m.time - launch(m)) / flight(m);
    if (t < 0) {
        const u = smooth(m.time / focus);
        const pose = mix(enemy, start, u);
        pose.zoom = 1 - 0.26 * Math.sin(Math.PI * u) + (start.zoom - 1) * u ** 4;
        return pose;
    }
    if (t < 1) {
        if (incoming) return mix(home, finish, smooth(t));
        const pose = mix(start, finish, t);
        // Pull up at the apex, then descend with the shell. Leave its arc visible above centre.
        pose.zoom = t < 0.5 ? start.zoom + (0.72 - start.zoom) * smooth(t * 2) : 0.72 + (finish.zoom - 0.72) * smooth(2 * t - 1);
        pose.y -= 0.1 * 4 * t * (1 - t);
        return pose;
    }
    const age = m.time - impact(m);
    const rest = incoming ? home : enemy;
    const pose = mix(finish, rest, smooth((age - observe) / pullBack));
    if (m.hit && age < 0.22) pose.x += 0.009 * Math.sin(age * 94) * (1 - age / 0.22);
    return incoming && !over ? mix(pose, enemy, returnProgress(m)) : pose;
}
