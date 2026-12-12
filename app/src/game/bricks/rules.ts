/**
 * Rules of „Тухлички“ (our own brick-breaker): a ball bounces off the walls, the paddle and the bricks. Where it
 * meets the paddle sets its way (the edge sends it out at up to 60°); bricks take 1–3 hits (steel ones never
 * break, on the hard level); some drop a capsule (a wide paddle, a slow ball, a life). Eight stages of our own
 * shapes; all pure geometry in field px.
 */

export const FIELD = { width: 360, height: 520 };
export const BALL_R = 7;
export const PADDLE = { y: 486, height: 12, width: 72, wide: 112 };
export const BRICK = { cols: 10, width: 33, height: 15, gap: 2, top: 54 };
/** Seconds a wide paddle / a slow ball lasts. */
export const POWER_S = 12;
export const CAPSULE = { width: 30, height: 14, speed: 120, chance: 0.12 };
/** The steepest bounce off the paddle, radians from straight up. */
export const MAX_BOUNCE = (60 * Math.PI) / 180;
/** The ball never flies flatter than this share of its speed upwards / downwards. */
const MIN_VY = 0.3;

export interface Level {
    /** The ball's speed, px/s, at the start; it grows a little with every brick hit, up to `max`. */
    speed: number;
    max: number;
    /** Steel bricks stay steel (else they are strong bricks). */
    steel: boolean;
    lives: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { speed: 280, max: 420, steel: false, lives: 4 },
    medium: { speed: 330, max: 500, steel: false, lives: 3 },
    hard: { speed: 380, max: 580, steel: true, lives: 3 },
};

/** Our stages: 10 columns; '.' none, 1–3 hits, '#' steel. */
export const STAGES: { name: string; rows: string[] }[] = [
    { name: 'Стълбичка', rows: ['1111111111', '1111111111', '2222222222', '1111111111', '1111111111'] },
    { name: 'Пирамида', rows: ['....33....', '...2222...', '..111111..', '.22222222.', '1111111111', '1111111111'] },
    { name: 'Сърце', rows: ['.22....22.', '2112..2112', '2111111112', '.21111112.', '..211112..', '...2112...', '....22....'] },
    { name: 'Шахмат', rows: ['1.1.1.1.1.', '.2.2.2.2.2', '1.1.1.1.1.', '.2.2.2.2.2', '3.3.3.3.3.', '.1.1.1.1.1'] },
    { name: 'Крепост', rows: ['2.2.22.2.2', '2222222222', '21#1111#12', '2111111112', '211.##.112', '2222222222'] },
    { name: 'Вълна', rows: ['1........1', '21......12', '321....123', '.321..123.', '..321123..', '...3223...', '....##....'] },
    { name: 'Диамант', rows: ['....33....', '...3223...', '..322223..', '.32211223.', '..322223..', '...3223...', '....33....'] },
    { name: 'Усмивка', rows: ['..222222..', '.21111112.', '21#1111#12', '2111111112', '21#1111#12', '.21####12.', '..222222..'] },
];

export interface Brick {
    x: number;
    y: number;
    /** Hits left; 0 = gone; −1 = steel. */
    hits: number;
    /** Hits it had at first (its points and look). */
    of: number;
}

export interface Ball {
    x: number;
    y: number;
    vx: number;
    vy: number;
    /** Resting on the paddle, waiting to be launched. */
    stuck: boolean;
}

export type CapsuleKind = 'wide' | 'slow' | 'life';

export interface Capsule {
    /** Its number (the field shows it by this). */
    id: number;
    x: number;
    y: number;
    kind: CapsuleKind;
}

/** The bricks of a stage (steel becomes a 2-hit brick when the level has no steel). */
export function stageBricks(stage: number, steel: boolean): Brick[] {
    const { rows } = STAGES[stage % STAGES.length];
    const left = (FIELD.width - BRICK.cols * (BRICK.width + BRICK.gap) + BRICK.gap) / 2;
    const bricks: Brick[] = [];
    rows.forEach((row, r) =>
        [...row].forEach((ch, c) => {
            if (ch === '.') return;
            const hits = ch === '#' ? (steel ? -1 : 2) : Number(ch);
            bricks.push({ x: left + c * (BRICK.width + BRICK.gap), y: BRICK.top + r * (BRICK.height + BRICK.gap), hits, of: hits });
        }),
    );
    return bricks;
}

/** Bricks still to break (steel ones do not count). */
export const bricksLeft = (bricks: Brick[]): number => bricks.filter((b) => b.hits > 0).length;

/** A way at an angle from straight up, at a speed. */
export const aim = (angle: number, speed: number): { vx: number; vy: number } => ({ vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed });

/** Keeps the ball's speed and never too flat. */
export function steady(vx: number, vy: number, speed: number): { vx: number; vy: number } {
    const len = Math.hypot(vx, vy) || 1;
    let nx = vx / len;
    let ny = vy / len;
    if (Math.abs(ny) < MIN_VY) {
        ny = Math.sign(ny || -1) * MIN_VY;
        nx = Math.sign(nx || 1) * Math.sqrt(1 - MIN_VY * MIN_VY);
    }
    return { vx: nx * speed, vy: ny * speed };
}

/** Where a circle overlaps a box: the push-out (along the shallower side), or null. */
export function overlap(cx: number, cy: number, r: number, bx: number, by: number, bw: number, bh: number): { nx: number; ny: number; depth: number } | null {
    const px = Math.max(bx, Math.min(cx, bx + bw));
    const py = Math.max(by, Math.min(cy, by + bh));
    const dx = cx - px;
    const dy = cy - py;
    if (dx * dx + dy * dy >= r * r) return null;
    // the side the centre is nearest to decides the bounce
    const left = cx - bx;
    const right = bx + bw - cx;
    const top = cy - by;
    const bottom = by + bh - cy;
    const inX = Math.min(left, right) + r;
    const inY = Math.min(top, bottom) + r;
    if (inX < inY) return { nx: left < right ? -1 : 1, ny: 0, depth: inX };
    return { nx: 0, ny: top < bottom ? -1 : 1, depth: inY };
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** Points for breaking a brick that took `of` hits. */
export const brickPoints = (of: number): number => (of < 0 ? 0 : of * 10);
export const STAGE_BONUS = 200;
