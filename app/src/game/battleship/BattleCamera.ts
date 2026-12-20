/** Camera coordinates use one board width as the unit. Enemy at y=0, home below it. */
export const HOME = 1.24;
type Point = { x: number; y: number };
export type Move = {
    kind: 'start' | 'out' | 'in';
    from: Point | null;
    slot: number | null;
    previousTarget?: Point;
    to: Point;
    time: number;
    landed: boolean;
    hit: boolean;
};
// One continuous track. The handoff changes the message and shell, not the camera.
const handoff = 1.15;
const pan = 1.45;
export const launch = (m: Move) => m.kind === 'in' ? 1.28 : 2;
export const flight = (m: Move) => m.kind === 'in' ? 1.4 : 1.85;
export const impact = (m: Move) => launch(m) + flight(m);
export const returnStart = (m: Move) => impact(m) + handoff;
export const duration = (m: Move, over = false) => m.kind === 'start' ? pan
    : returnStart(m) + (m.kind === 'out' && !over ? 0 : pan);

export function smooth(v: number): number {
    const t = Math.max(0, Math.min(1, v));
    const ramp = 1 / 3;
    const edge = Math.min(t, 1 - t);
    const u = edge / ramp;
    const distance = edge < ramp ? ramp * u ** 3 * (1 - 0.5 * u) : edge - ramp / 2;
    const progress = distance / (1 - ramp);
    return t < 0.5 ? progress : 1 - progress;
}
// Slow near the impact, then gradually pick up speed towards the next board.
function crossing(age: number) {
    const t = Math.max(0, Math.min(1, age / (handoff + pan)));
    return smooth(t ** 1.5);
}
export const focusProgress = (m: Move) => m.kind === 'in' ? crossing(m.time + handoff) : smooth(m.time / (launch(m) + 0.35));
export const returnProgress = (m: Move) => crossing(m.time - impact(m));
const enemy = { x: 0, y: 0, zoom: 1 };
const home = { x: 0, y: HOME, zoom: 1 };
function mix(a: typeof home, b: typeof home, t: number) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, zoom: a.zoom + (b.zoom - a.zoom) * t };
}

// Carry a gentle zoom through the impact while the pan reverses direction.
function lens(age: number) {
    const t = Math.max(0, Math.min(1, (age + 0.6) / (handoff + pan + 0.6)));
    return 0.04 * Math.sin(Math.PI * t) ** 2;
}

function depart(target: Point, destination: typeof home, age: number) {
    const pose = mix({ ...target, zoom: 1.18 }, destination, crossing(age));
    pose.zoom += lens(age);
    return pose;
}

export function camera(m: Move, over: boolean) {
    if (m.kind === 'start') return mix(home, enemy, smooth(m.time / duration(m)));
    const incoming = m.kind === 'in';
    const age = m.time - impact(m);
    if (age >= 0) {
        const nextBoard = incoming ? enemy : home;
        const finalBoard = incoming ? home : enemy;
        return depart(m.to, over ? finalBoard : nextBoard, age);
    }

    // Overlap approach and flight so the lens keeps moving as the gun fires.
    const approach = incoming
        ? depart(m.previousTarget ?? enemy, home, m.time + handoff)
        : mix(enemy, m.from ? { ...m.from, zoom: 1.16 } : home, focusProgress(m));
    const t = (m.time - launch(m)) / flight(m);
    if (t <= 0) return approach;
    const u = smooth(t);
    const pose = mix(approach, { ...m.to, zoom: 1.18 }, u);
    if (!incoming) {
        const lift = 4 * u * (1 - u);
        pose.zoom += (1 - pose.zoom) * lift;
        pose.y -= 0.065 * lift;
    }
    pose.zoom += lens(age);
    return pose;
}
