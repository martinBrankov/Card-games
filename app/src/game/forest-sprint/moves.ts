import { BRIDGE, bridgeAt, floorAt } from '../../components/sprintTrack';

export type Action = 'left' | 'right' | 'up' | 'down' | 'start' | 'pause';
export interface Prop {
    lane: number;
    at: number;
    kind: 'log' | 'gate' | 'rock' | 'coin' | 'heart';
    height: number;
}
export interface Run {
    phase: 'ready' | 'running' | 'paused' | 'over';
    lane: number;
    x: number;
    floor: number;
    cameraFloor: number;
    /** Height above the current running surface. */
    y: number;
    vy: number;
    slide: number;
    slideSince: number;
    distance: number;
    time: number;
    hearts: number;
    coins: number;
    safe: number;
    seed: number;
    next: number;
    nextBridge: number;
    objects: Prop[];
}
/** Hearts at the start, and the most one can have. */
const HEARTS = 3;
export const MAX_HEARTS = 5;
/** The first heart lies after this many metres, and about one in so many rows of obstacles has one. */
const HEART_FROM = 60;
const HEART_EVERY = 6;
export function fresh(seed: number): Run {
    const s: Run = {
        phase: 'ready',
        lane: 0,
        x: 0,
        floor: 0,
        cameraFloor: 0,
        y: 0,
        vy: 0,
        slide: 0,
        slideSince: 0,
        distance: 0,
        time: 0,
        hearts: HEARTS,
        coins: 0,
        safe: 0,
        seed,
        next: 24,
        nextBridge: BRIDGE.first,
        objects: [],
    };
    for (let i = 0; i < 5; i++) s.objects.push({ at: 5 + i * 2.7, lane: 0, kind: 'coin', height: 0.83 });
    populate(s);
    return s;
}
export const score = (s: Run) => Math.floor(s.distance) + 5 * s.coins;
function populate(s: Run) {
    const roll = (n: number) => {
        s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
        return Math.floor((s.seed / 4294967296) * n);
    };
    // A continuous line of coins leads from the approach up onto the deck and back down.
    while (s.nextBridge < s.distance + 105) {
        const lane = bridgeAt(s.nextBridge)!.lane;
        for (let i = -3; i <= BRIDGE.length; i += 3) {
            const at = s.nextBridge + i;
            s.objects.push({ at, lane, kind: 'coin', height: floorAt(at, lane) + 0.83 });
        }
        s.nextBridge += BRIDGE.period;
    }
    while (s.next < s.distance + 105) {
        const at = s.next,
            free = at === 24 ? 1 : roll(3) - 1;
        // Keep the approach clear and a route open on the ground alongside each bridge.
        const bridge = bridgeAt(at) ?? bridgeAt(at + 7) ?? bridgeAt(at - 5);
        if (bridge) {
            const kind = (['gate', 'log', 'rock'] as const)[roll(3)];
            s.objects.push({ at, lane: -bridge.lane, kind, height: 0 });
            if (at > HEART_FROM && roll(HEART_EVERY) === 0)
                s.objects.push({ at, lane: 0, kind: 'heart', height: 0.83 });
            s.next += 17 + roll(6);
            continue;
        }
        const blocked = [-1, 0, 1].filter((l) => l !== free);
        if (roll(2)) blocked.reverse();
        if (at === 24) blocked.sort((a, b) => b - a);
        if (at < 70 || roll(4) === 0) blocked.pop();
        for (const lane of blocked) {
            const kind = at === 24 ? 'log' : (['gate', 'log', 'rock'] as const)[roll(3)];
            s.objects.push({ at, lane, kind, height: 0 });
        }
        const jump = blocked.find((l) => s.objects.some((o) => o.at === at && o.lane === l && o.kind === 'log'));
        const arc = jump !== undefined && (at === 24 || roll(2) === 0);
        // a heart takes the place of the middle coin
        const heart = at > HEART_FROM && roll(HEART_EVERY) === 0;
        for (let i = -2; i <= 2; i++)
            s.objects.push({ at: at + i * 2.1, lane: arc ? jump! : free, kind: heart && !i ? 'heart' : 'coin', height: arc ? 2.45 - i * i * 0.37 : 0.83 });
        s.next += 17 + roll(6);
    }
}
export function act(s: Run, a: Action): Run {
    if (a === 'pause') return s.phase === 'running' ? { ...s, phase: 'paused' } : s.phase === 'paused' ? { ...s, phase: 'running' } : s;
    if (s.phase === 'paused') return { ...s, phase: 'running' };
    if (s.phase === 'over') return a === 'start' ? { ...fresh(s.seed), phase: 'running' } : s;
    const c: Run = { ...s, phase: 'running' };
    if (a === 'left' || a === 'right') c.lane = Math.max(-1, Math.min(1, c.lane + (a === 'left' ? -1 : 1)));
    if (a === 'up' && c.y === 0) {
        c.vy = 9.6;
        c.slide = 0;
    }
    if (a === 'down') {
        c.vy = -17;
        if (!c.slide) c.slideSince = c.time;
        c.slide = 0.78;
    }
    return c;
}
export function tick(s: Run, dt: number): Run {
    if (s.phase !== 'running') return s;
    const c = { ...s, objects: s.objects.slice() };
    // Substeps keep a laggy display from skipping contacts.
    while (dt > 0 && c.hearts) {
        const h = Math.min(dt, 1 / 90);
        dt -= h;
        c.time += h;
        c.distance += Math.min(21, 10 + c.distance * 0.014) * h;
        const previousFloor = c.floor;
        const oldX = c.x;
        c.x += Math.sign(c.lane - c.x) * Math.min(Math.abs(c.lane - c.x), h * 6.4);
        c.floor = floorAt(c.distance, c.x);
        // No climbing a vertical wall from the side. Jumping onto the low part is allowed.
        if (c.floor > previousFloor + c.y + 0.15) {
            c.x = oldX;
            c.lane = Math.round(oldX);
            c.floor = floorAt(c.distance, oldX);
        }
        // Follow a ramp on foot. Keep world height in flight or when stepping off a ledge.
        if (c.y > 0 || c.vy > 0 || previousFloor - c.floor > 0.08) c.y += previousFloor - c.floor;
        c.vy -= 24 * h;
        c.y = Math.max(0, c.y + h * c.vy);
        if (!c.y) c.vy = 0;
        // Track the ramps, easing down over the duration of a fall off the deck.
        c.cameraFloor = Math.max(c.floor, c.cameraFloor - 6.5 * h);
        c.slide = Math.max(0, c.slide - h);
        c.safe = Math.max(0, c.safe - h);
        for (const o of c.objects) {
            if (Math.abs(o.lane - c.x) > 0.48 || Math.abs(o.at - c.distance) > 0.72) continue;
            if (o.kind === 'coin' || o.kind === 'heart') {
                if (Math.abs(c.floor + c.y + 0.78 - o.height) < 1.02) {
                    if (o.kind === 'coin') c.coins++;
                    else c.hearts = Math.min(MAX_HEARTS, c.hearts + 1);
                    c.objects = c.objects.filter((p) => p !== o);
                }
            } else if (!c.safe && !(o.kind === 'log' && c.y > 1.03) && !(o.kind === 'gate' && c.slide > 0 && c.y < 0.12)) {
                c.hearts--;
                c.safe = 1.55;
                if (!c.hearts) c.phase = 'over';
            }
        }
    }
    c.objects = c.objects.filter((o) => o.at > c.distance - 3);
    populate(c);
    return c;
}
