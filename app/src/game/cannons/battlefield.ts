/**
 * The battlefield of „Канонада“ (pure: no drawing): the ground as a line of heights over the field (hills from
 * a seed, a flat place for each cannon), craters blown into it (the earth over a hole settles into it, so the
 * ground stays one line), the cannons standing on it, a shell's flight under gravity and wind, what it hits,
 * the damage of a blast, a cannon driving along the ground (a little each turn, on its own side, not up a
 * wall), the recoil that shakes its aim after every shot, and Георги's aim (he tries shots in his head and picks
 * the nearest, then misses a little – less on the harder levels and with every shot).
 */

export interface Pt {
    x: number;
    y: number;
}

export const FIELD = {
    width: 360,
    height: 480,
    gravity: 320,
    /** A shell at full power leaves the barrel this fast, px/s; the weakest shot is `minPower` of it. */
    speed: 370,
    minPower: 0.15,
    /** The strongest wind, px/s² sideways. */
    wind: 60,
} as const;

/** The ground is a height every `COLUMN` px; never deeper than `BEDROCK` (the field's bottom stays earth). */
export const COLUMN = 4;
export const BEDROCK = FIELD.height - 12;
/** The two cannons stand here (x), the left one first; their place is flat `PAD` px each way. */
export const CANNON_X = [44, FIELD.width - 44] as const;
const PAD = 18;
/** A cannon: its wheels' half spread (it leans with the ground under them), its body's middle above the ground, its barrel's pivot and length, px. */
export const CANNON = { half: 9, middle: 11, pivot: 16, barrel: 30, radius: 15 } as const;
const MAX_LEAN = 0.5;
/**
 * Driving (Martin: „move the cannon forward and back, with a limit“): at most `turn` px a turn, `step` px a
 * press; it cannot climb more than `climb` px over one step; each cannon stays on its side (`zones`, x).
 */
export const DRIVE = { turn: 40, step: 10, climb: 8, zones: [[12, 150], [210, 348]] } as const;
/** The recoil shakes the aim after each shot (Martin: „the sight must be knocked off after each shot“): by up to this much. */
export const RECOIL = { angle: 0.14, power: 0.1 } as const;
/** A blast: the crater's radius, how far it hurts, the most it takes (of 100), px. */
export const CRATER = 22;
export const BLAST = 44;
export const DAMAGE = 45;
export const HEALTH = 100;
/** A shell's flight: the step, s, and the longest flight, s; it leaves the field this far past its sides. */
const STEP = 1 / 120;
const LONGEST = 12;
const OUT = 40;
/** The shell ignores its own cannon for this long (it is leaving the muzzle), s. */
const MUZZLE_S = 0.2;

export type Player = 0 | 1;

export interface Ground {
    /** Height (y of the surface) at x = i × COLUMN. */
    top: number[];
    /** Columns a blast has touched (scorched, no grass). */
    burnt: boolean[];
}

export interface CannonState {
    x: number;
    /** The ground under its middle (y) and its lean, rad. */
    y: number;
    lean: number;
    health: number;
}

/** A shot: the barrel's angle (rad, 0 = to the right, π/2 = straight up) and its power (minPower…1). */
export interface Shot {
    angle: number;
    power: number;
}

/** Where a flight ended: a blast at `at` (on the ground or a cannon), or out of the field. */
export interface Impact {
    at: Pt;
    out: boolean;
    /** The cannon it hit, if any. */
    hit: Player | null;
    /** The flight's time, s. */
    time: number;
}

/** A random number generator from a seed (mulberry32): the same seed, the same battlefield. */
export function seeded(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The ground of a seed: a plain with a hill between the cannons (low or high, rarely none) and softer waves,
 * flattened where the cannons stand.
 */
export function makeGround(seed: number): Ground {
    const rnd = seeded(seed);
    const n = Math.floor(FIELD.width / COLUMN) + 1;
    const base = 352 + rnd() * 40;
    const hill = { x: 130 + rnd() * 100, height: rnd() < 0.12 ? 0 : 50 + rnd() * 120, width: 48 + rnd() * 40 };
    const waves = [0, 1, 2].map((k) => ({ length: [210, 120, 70][k] * (0.8 + rnd() * 0.4), phase: rnd() * Math.PI * 2, height: [26, 14, 6][k] * (0.5 + rnd()) }));
    const tilt = (rnd() - 0.5) * 50;
    const top: number[] = [];
    for (let i = 0; i < n; i++) {
        const x = i * COLUMN;
        let y = base - hill.height * Math.exp(-(((x - hill.x) / hill.width) ** 2)) + tilt * (x / FIELD.width - 0.5);
        for (const w of waves) y -= w.height * Math.sin((x / w.length) * Math.PI * 2 + w.phase);
        top.push(Math.max(150, Math.min(BEDROCK - 40, y)));
    }
    for (const cx of CANNON_X) flatten(top, cx);
    return { top, burnt: top.map(() => false) };
}

/**
 * Levels the ground round a cannon's place: its middle's height `PAD` px towards the field's middle and all the
 * way to the field's side behind it (no step at the edge), blending out over `PAD` px more towards the middle.
 */
function flatten(top: number[], cx: number): void {
    const level = top[Math.round(cx / COLUMN)];
    const outward = cx < FIELD.width / 2 ? -1 : 1;
    for (let i = 0; i < top.length; i++) {
        const d = Math.abs(i * COLUMN - cx);
        if (d <= PAD || Math.sign(i * COLUMN - cx) === outward) top[i] = level;
        else if (d < PAD * 2) {
            const k = (d - PAD) / PAD;
            top[i] = level * (1 - k) + top[i] * k;
        }
    }
}

/** The ground's height at `x` (between the columns: along the line; past the field's sides: as at its edge). */
export function groundAt(g: Ground, x: number): number {
    const last = g.top.length - 1;
    const f = Math.max(0, Math.min(last, x / COLUMN));
    const i = Math.min(last - 1, Math.floor(f));
    const k = f - i;
    return g.top[i] * (1 - k) + g.top[i + 1] * k;
}

/**
 * A crater: the circle at `at` taken out of the ground; the earth above the hole in each column settles into
 * it (the column gets as much lower as the circle took of it), never below the bedrock. Returns the new ground.
 */
export function carve(g: Ground, at: Pt, radius = CRATER): Ground {
    const top = g.top.slice();
    const burnt = g.burnt.slice();
    for (let i = 0; i < top.length; i++) {
        const dx = i * COLUMN - at.x;
        if (Math.abs(dx) >= radius) continue;
        const h = Math.sqrt(radius * radius - dx * dx);
        const taken = Math.max(0, Math.min(at.y + h, BEDROCK) - Math.max(at.y - h, top[i]));
        if (taken <= 0 && top[i] > at.y + h) continue;
        top[i] = Math.min(BEDROCK, top[i] + taken);
        burnt[i] = true;
    }
    return { top, burnt };
}

/**
 * A cannon standing on the ground at `x`: on the ground under its middle (a crater under it lets it down into
 * the hole), leaning with the ground under its two wheels (at most `MAX_LEAN`).
 */
export function standing(g: Ground, x: number, health: number): CannonState {
    const left = groundAt(g, x - CANNON.half);
    const right = groundAt(g, x + CANNON.half);
    const lean = Math.max(-MAX_LEAN, Math.min(MAX_LEAN, Math.atan2(right - left, CANNON.half * 2)));
    return { x, y: groundAt(g, x), lean, health };
}

/**
 * Cannon `p` driven by `dx` px (cut to its side of the field): where it stands then, or null when it cannot go
 * (the ground there is a wall: more than `DRIVE.climb` px higher per step, or nothing left on its side that way).
 */
export function drive(g: Ground, c: CannonState, p: Player, dx: number): CannonState | null {
    const [low, high] = DRIVE.zones[p];
    const x = Math.max(low, Math.min(high, c.x + dx));
    const moved = Math.abs(x - c.x);
    if (moved < 0.5) return null;
    if (c.y - groundAt(g, x) > (DRIVE.climb * moved) / DRIVE.step) return null;
    return standing(g, x, c.health);
}

/** How far cannon `p` can still drive each way this turn (`left` px of the turn's drive left), over ground it can climb. */
export function reach(g: Ground, c: CannonState, p: Player, left: number): [number, number] {
    const out: [number, number] = [c.x, c.x];
    for (const [k, dir] of [[0, -1], [1, 1]] as const) {
        let at = c;
        let budget = left;
        while (budget > 0.5) {
            const next = drive(g, at, p, dir * Math.min(DRIVE.step, budget));
            if (!next) break;
            budget -= Math.abs(next.x - at.x);
            at = next;
        }
        out[k] = at.x;
    }
    return out;
}

/** The aim after the recoil: the angle and the power each knocked off by up to `RECOIL` (still upwards, still within power). */
export function shaken(s: Shot, rnd: () => number): Shot {
    const angle = Math.max(0.05, Math.min(Math.PI - 0.05, s.angle + (rnd() * 2 - 1) * RECOIL.angle));
    return { angle, power: Math.max(FIELD.minPower, Math.min(1, s.power + (rnd() * 2 - 1) * RECOIL.power)) };
}

/** The middle of a cannon's body (what a blast's distance is measured to). */
export function body(c: CannonState): Pt {
    return { x: c.x + Math.sin(c.lean) * CANNON.middle, y: c.y - Math.cos(c.lean) * CANNON.middle };
}

/** The barrel's pivot (it turns round it) of a cannon. */
export function pivot(c: CannonState): Pt {
    return { x: c.x + Math.sin(c.lean) * CANNON.pivot, y: c.y - Math.cos(c.lean) * CANNON.pivot };
}

/** Where a shell leaves the barrel, and how fast (px/s), for a shot. */
export function launch(c: CannonState, s: Shot): { at: Pt; v: Pt } {
    const p = pivot(c);
    const dir = { x: Math.cos(s.angle), y: -Math.sin(s.angle) };
    const speed = FIELD.speed * Math.max(FIELD.minPower, Math.min(1, s.power));
    return { at: { x: p.x + dir.x * CANNON.barrel, y: p.y + dir.y * CANNON.barrel }, v: { x: dir.x * speed, y: dir.y * speed } };
}

/** A shell in flight: where it is, how fast, since when. */
export interface Shell {
    at: Pt;
    v: Pt;
    time: number;
}

/**
 * Moves a shell on by `dt` s (in small steps): gravity down, the wind sideways. Returns where it ended when it
 * hit the ground or a cannon (not the one that fired it, while it leaves the muzzle) or left the field; else null.
 */
export function fly(shell: Shell, dt: number, g: Ground, cannons: readonly CannonState[], wind: number, from: Player): Impact | null {
    let left = dt;
    while (left > 1e-9) {
        const h = Math.min(STEP, left);
        left -= h;
        // exact for a steady pull over the step
        shell.at.x += shell.v.x * h + (wind * h * h) / 2;
        shell.at.y += shell.v.y * h + (FIELD.gravity * h * h) / 2;
        shell.v.x += wind * h;
        shell.v.y += FIELD.gravity * h;
        shell.time += h;
        const { x, y } = shell.at;
        for (const p of [0, 1] as const) {
            if (p === from && shell.time < MUZZLE_S) continue;
            const b = body(cannons[p]);
            if (Math.hypot(x - b.x, y - b.y) < CANNON.radius) return { at: { x, y }, out: false, hit: p, time: shell.time };
        }
        if (x < -OUT || x > FIELD.width + OUT || shell.time > LONGEST) return { at: { x, y }, out: true, hit: null, time: shell.time };
        if (x >= 0 && x <= FIELD.width && y >= groundAt(g, x)) return { at: { x, y: groundAt(g, x) }, out: false, hit: null, time: shell.time };
        if ((x < 0 || x > FIELD.width) && y >= groundAt(g, x)) return { at: { x, y }, out: true, hit: null, time: shell.time };
    }
    return null;
}

/** The whole flight of a shot (for Георги's thinking and the checks). */
export function impactOf(g: Ground, cannons: readonly CannonState[], from: Player, s: Shot, wind: number): Impact {
    const l = launch(cannons[from], s);
    const shell: Shell = { at: l.at, v: l.v, time: 0 };
    return fly(shell, LONGEST + 1, g, cannons, wind, from)!;
}

/** The first `seconds` of a shot's path without the wind, every `every` s: the aiming dots. */
export function aimDots(c: CannonState, s: Shot, seconds = 0.45, every = 0.05): Pt[] {
    const l = launch(c, s);
    const dots: Pt[] = [];
    for (let t = every; t <= seconds + 1e-9; t += every) dots.push({ x: l.at.x + l.v.x * t, y: l.at.y + l.v.y * t + (FIELD.gravity * t * t) / 2 });
    return dots;
}

/** What a blast at `at` takes from each cannon: the most right on it, nothing `BLAST` px away; out of the field nothing. */
export function damageOf(impact: Impact, cannons: readonly CannonState[]): [number, number] {
    if (impact.out) return [0, 0];
    return cannons.map((c, p) => {
        if (impact.hit === p) return DAMAGE;
        const b = body(c);
        const d = Math.hypot(impact.at.x - b.x, impact.at.y - b.y);
        return d >= BLAST ? 0 : Math.round(DAMAGE * (1 - d / BLAST));
    }) as [number, number];
}

/** The aim from a cannon's pivot towards a point (the finger): its angle (upwards only) and its power (`reach` px = full). */
export function aimAt(c: CannonState, to: Pt, reach: number): Shot {
    const p = pivot(c);
    const dx = to.x - p.x;
    const dy = Math.min(0, to.y - p.y);
    const angle = dx === 0 && dy === 0 ? Math.PI / 4 : Math.atan2(-dy, dx);
    return { angle, power: Math.max(FIELD.minPower, Math.min(1, Math.hypot(dx, dy) / reach)) };
}

/** How sure Георги's hand is on a level: his angle and power miss by up to this much at first, and this much less with each shot. */
export const BOT_HAND = {
    easy: { angle: 0.3, power: 0.2, learn: 0.95 },
    medium: { angle: 0.21, power: 0.14, learn: 0.9 },
    hard: { angle: 0.13, power: 0.09, learn: 0.82 },
} as const;
export type BotLevel = keyof typeof BOT_HAND;
/** His hand never gets steadier than this share of its first miss. */
const BOT_STEADIEST = 0.45;

/**
 * Георги's shot from cannon `from` at the other: he tries angles and powers in his head (the wind and the hills
 * included) and keeps the one that lands nearest, never one that would hit himself; then his hand misses a little
 * (`BOT_HAND`, less after each of his shots `tries`).
 */
export function botShot(g: Ground, cannons: readonly CannonState[], from: Player, wind: number, level: BotLevel, tries: number, rnd: () => number): Shot {
    const target = body(cannons[from === 0 ? 1 : 0]);
    const self = body(cannons[from]);
    const towards = target.x > self.x ? 1 : -1;
    const score = (s: Shot): number => {
        const hit = impactOf(g, cannons, from, s, wind);
        if (hit.out) return 1e6 + Math.abs(hit.at.x - target.x);
        const own = Math.hypot(hit.at.x - self.x, hit.at.y - self.y) < BLAST ? 1e5 : 0;
        return own + Math.hypot(hit.at.x - target.x, (hit.at.y - target.y) * 0.5);
    };
    const toAngle = (deg: number) => (towards > 0 ? (deg * Math.PI) / 180 : Math.PI - (deg * Math.PI) / 180);
    let best: Shot = { angle: toAngle(45), power: 0.8 };
    let bestScore = Infinity;
    for (let deg = 12; deg <= 82; deg += 2.5)
        for (let power = 0.3; power <= 1.0001; power += 0.025) {
            const s = { angle: toAngle(deg), power };
            const v = score(s);
            if (v < bestScore) [best, bestScore] = [s, v];
        }
    // finer round the best
    const coarse = best;
    for (let da = -0.04; da <= 0.04001; da += 0.01)
        for (let dp = -0.02; dp <= 0.02001; dp += 0.005) {
            const s = { angle: coarse.angle + da, power: Math.max(FIELD.minPower, Math.min(1, coarse.power + dp)) };
            const v = score(s);
            if (v < bestScore) [best, bestScore] = [s, v];
        }
    const hand = BOT_HAND[level];
    const k = Math.max(BOT_STEADIEST, hand.learn ** tries);
    const miss = (size: number) => (rnd() * 2 - 1) * size * k;
    return { angle: best.angle + miss(hand.angle), power: Math.max(FIELD.minPower, Math.min(1, best.power + miss(hand.power))) };
}
