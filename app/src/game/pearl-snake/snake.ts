/**
 * „Бисерна змия“: the snake of pearls and the shots – pure (no Pixi). A run is one track: the pearls lie along it
 * from the tail (index 0) to the head; the tail is pushed forward, every pearl it touches goes with it, pearls
 * after a gap slide back. A shot that hits a pearl slides into the snake beside it and makes room; three or more of a
 * colour touching each other pop. When a group pops between two parts, the front part is
 * pulled back to the rear – if that makes three, they pop too (a chain). The head at the treasure loses the run; no
 * pearls left wins it. `step()` is called every frame with the time that passed.
 */
import { BALL_R, FIELD, GAP, TRACKS, pointAt, type Pt, type Track } from './track';

/** How hard: the menu's levels. */
export type SnakeMode = 'easy' | 'medium' | 'hard';

/** Colours of pearls (0 … 5): ruby, amber, emerald, sapphire, amethyst, pearl. */
export const COLOURS = 6;

/** Per level: colours in play, the snake's speed (px/s) and how many pearls per 1000 px of track (on the first track). */
export const LEVELS: Record<SnakeMode, { colours: number; speed: number; perKm: number }> = {
    easy: { colours: 4, speed: 17, perKm: 13 },
    medium: { colours: 5, speed: 22, perKm: 16 },
    hard: { colours: 6, speed: 27, perKm: 19 },
};
/** Each next track: this much faster and longer (a fraction per track played). */
export const STAGE_STEP = { speed: 0.06, pearls: 0.06 };

/** A shot flies this fast, px/s; the next one can go this soon, s. */
export const SHOT_SPEED = 720;
export const RELOAD = 0.2;
/** It comes out of the shooter this far from its middle, px. */
export const MUZZLE = 18;
/** The snake rushes in this fast, then slows to its speed over this many px. */
export const RUSH = { speed: 260, ease: 140 };
/** Near the treasure (past this fraction of the track) it crawls slower, by this factor. */
export const SLOW = { from: 0.85, factor: 0.6 };
/** A part pulled back across a gap moves this fast, px/s. */
export const PULL = 320;
/** A pearl that came in grows to its full room in this long, s. */
export const GROW = 0.12;
/** After the head reaches the treasure, the snake slides into it this fast, px/s. */
export const SWALLOW = 560;
/** Points: per popped pearl (× the chain), and for clearing a track. */
export const POINTS = { pearl: 10, clear: 1000 };
/** A pearl run of this many pops. */
export const MATCH = 3;
/** The simulation advances in steps of at most this, s. */
const MAX_STEP = 1 / 120;
/** A shot moves at most this far between two looks for a pearl, px. */
const SHOT_STEP = 5;
/** A shot hits a pearl when their middles are closer than this, px. */
const HIT = GAP * 0.92;
/** Two pearls closer than their room + this touch, px. */
const EPS = 0.5;

export interface Pearl {
    id: number;
    colour: number;
    /** How far along the track its middle is, px (below 0: still in the burrow). */
    s: number;
    /** How much room it takes (0 … 1): a pearl that just came in grows and pushes the others on. */
    size: number;
    /** Where it was hit (it slides from there into its place while it grows); null when in place. */
    from: Pt | null;
}

export interface Shot {
    id: number;
    colour: number;
    x: number;
    y: number;
    /** Its direction (a unit vector). */
    dx: number;
    dy: number;
}

export interface Run {
    track: number;
    pearls: Pearl[];
    shots: Shot[];
    /** The shooter's pearl and the next one. */
    load: [number, number];
    colours: number;
    speed: number;
    /** The random state (the colours of the shooter's pearls). */
    rng: number;
    nextId: number;
    /** Until the next shot may go, s. */
    reload: number;
    /** How many pops followed one another without a shot between (1 = a plain pop). */
    chain: number;
    /** Points of this run. */
    points: number;
    /** Pearls to look at for a run of three: after they grew in, or where two parts met. */
    checks: { id: number; joined: boolean }[];
    over: 'won' | 'lost' | null;
}

/** A popped pearl: where it was. */
export interface PoppedPearl {
    id: number;
    colour: number;
    x: number;
    y: number;
}

export type SnakeEvent =
    | { type: 'shot'; id: number; colour: number }
    | { type: 'inserted'; id: number }
    | { type: 'missed'; id: number }
    | { type: 'impact'; x: number; y: number }
    | { type: 'popped'; pearls: PoppedPearl[]; chain: number; points: number }
    | { type: 'cleared'; bonus: number }
    | { type: 'reached' };

export interface RunStep {
    run: Run;
    events: SnakeEvent[];
}

/** The track of the `stage`-th run (0-based; the tracks come round again). */
export function trackOf(stage: number): Track {
    return TRACKS[stage % TRACKS.length];
}

/** A random number 0 … 1 from the run's state (mulberry32); the state moves on. */
function random(run: Run): number {
    run.rng = (run.rng + 0x6d2b79f5) >>> 0;
    let t = run.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** How many pearls the snake of a run has. */
export function pearlCount(mode: SnakeMode, stage: number): number {
    const t = trackOf(stage);
    return Math.round(((LEVELS[mode].perKm * t.length) / 1000) * (1 + STAGE_STEP.pearls * stage));
}

/**
 * A new run of the `stage`-th track: the whole snake in the burrow, its head at the track's start. The colours
 * come in short runs (a pearl repeats the one before it about half the time, never three in a row).
 */
export function newRun(mode: SnakeMode, stage: number, seed: number): Run {
    const level = LEVELS[mode];
    const run: Run = {
        track: stage % TRACKS.length,
        pearls: [],
        shots: [],
        load: [0, 0],
        colours: level.colours,
        speed: level.speed * (1 + STAGE_STEP.speed * stage),
        rng: seed >>> 0,
        nextId: 1,
        reload: 0,
        chain: 0,
        points: 0,
        checks: [],
        over: null,
    };
    const count = pearlCount(mode, stage);
    const colours: number[] = [];
    for (let i = 0; i < count; i++) {
        const prev = colours[i - 1];
        const twice = i >= 2 && colours[i - 2] === prev;
        let colour = Math.floor(random(run) * run.colours);
        if (i > 0 && !twice && random(run) < 0.45) colour = prev;
        while (twice && colour === prev) colour = Math.floor(random(run) * run.colours);
        colours.push(colour);
    }
    run.pearls = colours.map((colour, i) => ({ id: run.nextId++, colour, s: -(count - 1 - i) * GAP, size: 1, from: null }));
    run.load = [pick(run), pick(run)];
    return run;
}

/** A copy that can be changed (pearls and shots copied one by one). */
function copy(run: Run): Run {
    return {
        ...run,
        pearls: run.pearls.map((p) => ({ ...p })),
        shots: run.shots.map((s) => ({ ...s })),
        load: [...run.load] as [number, number],
        checks: [...run.checks],
    };
}

/** The colours of the pearls in sight (or of all, while none is out yet). */
export function coloursInPlay(run: Run): number[] {
    const seen = new Set(run.pearls.filter((p) => p.s >= 0).map((p) => p.colour));
    const all = seen.size ? seen : new Set(run.pearls.map((p) => p.colour));
    return [...all].sort((a, b) => a - b);
}

/** A colour for the shooter: one of those in play. */
function pick(run: Run): number {
    const colours = coloursInPlay(run);
    if (!colours.length) return Math.floor(random(run) * run.colours);
    return colours[Math.floor(random(run) * colours.length)];
}

/** The room between pearl `i` and the next one when they touch, px. */
function room(pearls: Pearl[], i: number): number {
    return (GAP * (pearls[i].size + pearls[i + 1].size)) / 2;
}

function touching(pearls: Pearl[], i: number): boolean {
    return pearls[i + 1].s - pearls[i].s <= room(pearls, i) + EPS;
}

/** The last pearl of the part that starts at `i` (they touch one another up to it). */
export function partEnd(pearls: Pearl[], i: number): number {
    let k = i;
    while (k + 1 < pearls.length && touching(pearls, k)) k++;
    return k;
}

/** How fast the tail pushes now: rushing in at first, slowing near the treasure. */
export function speedNow(run: Run): number {
    const pearls = run.pearls;
    if (!pearls.length) return 0;
    const t = TRACKS[run.track];
    const front = pearls[partEnd(pearls, 0)].s;
    const introEnd = t.intro * t.length;
    if (front < introEnd) return RUSH.speed;
    if (front < introEnd + RUSH.ease) return RUSH.speed + ((run.speed - RUSH.speed) * (front - introEnd)) / RUSH.ease;
    return front > SLOW.from * t.length ? run.speed * SLOW.factor : run.speed;
}

/** The shooter fires its pearl at `angle` (when it may: loaded, the run on). */
export function shoot(run: Run, angle: number): RunStep {
    if (run.over || run.reload > 0) return { run, events: [] };
    const r = copy(run);
    const at = TRACKS[r.track].shooter;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const shot: Shot = { id: r.nextId++, colour: r.load[0], x: at.x + dx * MUZZLE, y: at.y + dy * MUZZLE, dx, dy };
    r.shots.push(shot);
    r.load = [r.load[1], pick(r)];
    r.reload = RELOAD;
    return { run: r, events: [{ type: 'shot', id: shot.id, colour: shot.colour }] };
}

/** The shooter's two pearls change places. */
export function swap(run: Run): RunStep {
    if (run.over) return { run, events: [] };
    return { run: { ...run, load: [run.load[1], run.load[0]] }, events: [] };
}

/** `dt` s of the run: the snake crawls, shots fly and slide in, runs of three pop, parts pull back; the end. */
export function step(run: Run, dt: number): RunStep {
    if (run.over === 'won' || dt <= 0) return { run, events: [] };
    const r = copy(run);
    const events: SnakeEvent[] = [];
    let left = dt;
    while (left > 1e-9 && r.over !== 'won') {
        const h = Math.min(MAX_STEP, left);
        left -= h;
        if (r.over === 'lost') swallow(r, h);
        else substep(r, h, events);
    }
    return { run: r, events };
}

/** After the head reached the treasure: everything slides on into it, and is gone there. */
function swallow(r: Run, h: number): void {
    const end = TRACKS[r.track].length;
    for (const p of r.pearls) p.s += SWALLOW * h;
    r.pearls = r.pearls.filter((p) => p.s < end);
}

function substep(r: Run, h: number, events: SnakeEvent[]): void {
    const t = TRACKS[r.track];
    const pearls = r.pearls;
    r.reload = Math.max(0, r.reload - h);
    // pearls that came in grow; grown, they are looked at
    for (const p of pearls) {
        if (p.size >= 1) continue;
        p.size = Math.min(1, p.size + h / GROW);
        if (p.size < 1) continue;
        p.from = null;
        r.checks.push({ id: p.id, joined: false });
    }
    // Indices stay stable until flyShots. Pull every separated part, regardless of colour.
    const gaps: number[] = [];
    for (let i = 0; i + 1 < pearls.length; i++) if (!touching(pearls, i)) gaps.push(i);
    if (pearls.length) pearls[0].s += speedNow(r) * h;
    for (const i of gaps) {
        if (touching(pearls, i) || pearls[i].size < 1 || pearls[i + 1].size < 1) continue;
        const end = partEnd(pearls, i + 1);
        for (let k = i + 1; k <= end; k++) pearls[k].s -= PULL * h;
    }
    // nothing goes through the pearl before it: a pearl that is touched is pushed on
    for (let i = 0; i + 1 < pearls.length; i++) {
        const need = pearls[i].s + room(pearls, i);
        if (pearls[i + 1].s < need) pearls[i + 1].s = need;
    }
    // Only a new same-colour seam can trigger a chain.
    for (const i of gaps) {
        if (!touching(pearls, i)) continue;
        const rear = pearls[i], front = pearls[i + 1];
        events.push({ type: 'impact', ...xy(pointAt(t, (rear.s + front.s) / 2)) });
        if (rear.colour === front.colour) r.checks.push({ id: rear.id, joined: true });
    }
    flyShots(r, t, h, events);
    popRuns(r, t, events);
    if (!r.pearls.length) {
        r.over = 'won';
        r.shots = [];
        r.points += POINTS.clear;
        events.push({ type: 'cleared', bonus: POINTS.clear });
        return;
    }
    const head = r.pearls[r.pearls.length - 1];
    if (head.s + BALL_R >= t.length) {
        r.over = 'lost';
        r.shots = [];
        events.push({ type: 'reached' });
    }
}

/** The shots fly on; one that meets a pearl slides into the snake beside it, one that leaves the field is gone. */
function flyShots(r: Run, t: Track, h: number, events: SnakeEvent[]): void {
    const kept: Shot[] = [];
    for (const shot of r.shots) {
        let way = SHOT_SPEED * h;
        let hit = -1;
        while (way > 0 && hit < 0) {
            const d = Math.min(SHOT_STEP, way);
            way -= d;
            shot.x += shot.dx * d;
            shot.y += shot.dy * d;
            hit = pearlAt(r, t, shot.x, shot.y);
        }
        if (hit >= 0) {
            insert(r, t, shot, hit);
            events.push({ type: 'inserted', id: shot.id });
        } else if (shot.x < -GAP || shot.x > FIELD.width + GAP || shot.y < -GAP || shot.y > FIELD.height + GAP) {
            events.push({ type: 'missed', id: shot.id });
        } else kept.push(shot);
    }
    r.shots = kept;
}

/** The pearl in sight nearest to (x, y) closer than `HIT`, or −1. */
function pearlAt(r: Run, t: Track, x: number, y: number): number {
    let best = -1;
    let bestD = HIT * HIT;
    r.pearls.forEach((p, i) => {
        if (p.s < -BALL_R || p.s > t.length) return;
        const q = pointAt(t, p.s);
        const d = (q.x - x) ** 2 + (q.y - y) ** 2;
        if (d < bestD) [best, bestD] = [i, d];
    });
    return best;
}

/** The shot comes into the snake next to pearl `j` – ahead of it or behind it, on the side it came from – with no room yet. */
function insert(r: Run, t: Track, shot: Shot, j: number): void {
    const target = r.pearls[j];
    const q = pointAt(t, target.s);
    const ahead = (shot.x - q.x) * Math.cos(q.angle) + (shot.y - q.y) * Math.sin(q.angle) > 0;
    const pearl: Pearl = { id: shot.id, colour: shot.colour, s: target.s + (ahead ? GAP / 2 : -GAP / 2), size: 0, from: { x: shot.x, y: shot.y } };
    r.pearls.splice(ahead ? j + 1 : j, 0, pearl);
}

/** The run of one colour round pearl `i` that touch one another (all grown in): [first, last], or null. */
export function runAt(pearls: Pearl[], i: number): [number, number] | null {
    const p = pearls[i];
    if (!p || p.size < 1) return null;
    let lo = i;
    let hi = i;
    while (lo > 0 && pearls[lo - 1].colour === p.colour && pearls[lo - 1].size >= 1 && touching(pearls, lo - 1)) lo--;
    while (hi + 1 < pearls.length && pearls[hi + 1].colour === p.colour && pearls[hi + 1].size >= 1 && touching(pearls, hi)) hi++;
    return [lo, hi];
}

/** Runs of three or more where pearls grew in or parts met pop; the shooter keeps only colours still in play. */
function popRuns(r: Run, t: Track, events: SnakeEvent[]): void {
    const checks = r.checks;
    r.checks = [];
    for (const check of checks) {
        const i = r.pearls.findIndex((p) => p.id === check.id);
        if (i < 0) continue;
        if (r.pearls[i].size < 1) {
            r.checks.push(check);
            continue;
        }
        const found = runAt(r.pearls, i);
        if (!found || found[1] - found[0] + 1 < MATCH) continue;
        const [lo, hi] = found;
        r.chain = check.joined ? r.chain + 1 : 1;
        const gone = r.pearls.splice(lo, hi - lo + 1);
        const points = gone.length * POINTS.pearl * r.chain;
        r.points += points;
        const popped = gone.map((p) => ({ id: p.id, colour: p.colour, ...xy(pointAt(t, p.s)) }));
        events.push({ type: 'popped', pearls: popped, chain: r.chain, points });
    }
    if (!r.pearls.length) return;
    const colours = coloursInPlay(r);
    r.load = r.load.map((c) => (colours.includes(c) ? c : pick(r))) as [number, number];
}

function xy(p: Pt): Pt {
    return { x: p.x, y: p.y };
}

/**
 * Where a shot at `angle` would first meet a pearl in sight, if the snake stood still: the pearl's index and the
 * shot's middle at that moment, or null (it would leave the field).
 */
export function aimHit(run: Run, angle: number): { i: number; at: Pt } | null {
    const t = TRACKS[run.track];
    const o = t.shooter;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let best: { i: number; at: Pt } | null = null;
    let first = Infinity;
    run.pearls.forEach((p, i) => {
        if (p.s < -BALL_R || p.s > t.length) return;
        const q = pointAt(t, p.s);
        const along = (q.x - o.x) * dx + (q.y - o.y) * dy;
        const off = Math.abs((q.x - o.x) * dy - (q.y - o.y) * dx);
        if (along < MUZZLE || off >= HIT) return;
        const meet = along - Math.sqrt(HIT * HIT - off * off);
        if (meet < first) [first, best] = [meet, { i, at: { x: o.x + dx * meet, y: o.y + dy * meet } }];
    });
    return best;
}

/** How far along its track the snake's head is (0 … 1). */
export function headProgress(run: Run): number {
    const t = TRACKS[run.track];
    const head = run.pearls[run.pearls.length - 1];
    return head ? Math.max(0, head.s) / t.length : 0;
}
