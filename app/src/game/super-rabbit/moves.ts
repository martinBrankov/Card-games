import type { RabbitRun } from '../../components';
import { COURSE, PADS, POSTS, foes, items } from './level';

export type Press = 'jump' | 'drop' | 'hit';
/** What is held down: the direction and the hit button. */
export interface Held {
    dir: number;
    hit: boolean;
}

/** One run through the forest: what the view draws, and what only the rules need. */
export interface Run extends RabbitRun {
    held: Held;
    vy: number;
    /** The height of what it stands on, null in the air. */
    standing: number | null;
    /** Seconds: a jump just after an edge, a jump and a hit pressed a little early, the pause between two hits. */
    grace: number;
    jumpWish: number;
    hitWish: number;
    cool: number;
    /** Counters the game turns into sounds. */
    jumps: number;
    swings: number;
}

export const HEARTS = 3;
const STEP_S = 1 / 120;
const SPEED = 374;
const GRAVITY = 1770;
const JUMP = 812;
const BOUNCE = 550;
const HIT_S = 0.21;
const COOL_S = 0.35;
const SAFE_S = 1.6;
const BODY = 106;

export function fresh(): Run {
    return {
        phase: 'playing', time: 0, x: COURSE.start, h: 0, vx: 0, vy: 0, facing: 1, standing: 0, hearts: HEARTS,
        carrots: 0, gems: 0, kills: 0, safe: 0, hit: 0, cool: 0, grace: 0, jumpWish: 0, hitWish: 0, jumps: 0, swings: 0,
        held: { dir: 0, hit: false }, items: items(), foes: foes(),
    };
}

/** Pause and back; a finished run stays finished. */
export function pause(s: Run): Run {
    if (s.phase === 'pause') return { ...s, phase: 'playing' };
    if (s.phase !== 'playing') return s;
    return { ...s, phase: 'pause', held: { dir: 0, hit: false }, jumpWish: 0, hitWish: 0 };
}

export const hold = (s: Run, held: Held): Run => (s.phase === 'playing' ? { ...s, held } : s);

export function press(s: Run, key: Press): Run {
    if (s.phase !== 'playing') return s;
    if (key === 'jump') return { ...s, jumpWish: 0.15 };
    if (key === 'hit') return { ...s, hitWish: 0.12 };
    // Down: through the ledge, or faster to the ground.
    return s.h > 0 ? { ...s, standing: null, grace: 0, h: Math.max(0, s.h - 2), vy: -500 } : s;
}

/** Short steps, so a slow frame cannot skip a ledge or an enemy. */
export function tick(before: Run, dt: number): Run {
    if (before.phase !== 'playing' || dt <= 0) return before;
    const s: Run = { ...before, items: before.items.map((i) => ({ ...i })), foes: before.foes.map((f) => ({ ...f })) };
    for (let left = dt; left > 1e-9 && s.phase === 'playing'; left -= STEP_S) step(s, Math.min(left, STEP_S));
    return s;
}

function step(s: Run, dt: number): void {
    s.time += dt;
    for (const key of ['safe', 'hit', 'cool'] as const) s[key] = Math.max(0, s[key] - dt);
    const from = s.h;
    walk(s, dt);
    fall(s, dt);
    collect(s);
    fight(s, from);
    if (s.phase === 'playing' && s.x >= COURSE.end - 18) s.phase = 'won';
}

function walk(s: Run, dt: number): void {
    const { dir } = s.held;
    if (dir) s.facing = Math.sign(dir);
    s.vx += (dir * SPEED - s.vx) * Math.min(1, dt * 19);
    s.x = Math.max(42, Math.min(COURSE.end, s.x + s.vx * dt));
    s.jumpWish -= dt;
    s.hitWish -= dt;
    s.grace = s.standing !== null ? 0.09 : s.grace - dt;
    if (s.jumpWish > 0 && s.grace > 0) {
        s.vy = JUMP;
        s.standing = null;
        s.grace = s.jumpWish = 0;
        s.jumps++;
    }
    if ((s.hitWish > 0 || s.held.hit) && !s.cool) {
        s.hitWish = 0;
        s.hit = HIT_S;
        s.cool = COOL_S;
        s.swings++;
    }
}

function fall(s: Run, dt: number): void {
    const from = s.h;
    s.vy -= GRAVITY * dt;
    s.h += s.vy * dt;
    s.standing = null;
    if (s.vy > 0) return;
    const pad = PADS.find((p) => Math.abs(s.x - p.x) < p.w * 0.47 && from >= p.h && s.h <= p.h);
    const floor = pad ? pad.h : s.h <= 0 ? 0 : null;
    if (floor === null) return;
    s.standing = s.h = floor;
    s.vy = 0;
}

function collect(s: Run): void {
    for (const item of s.items) {
        if (item.taken || Math.abs(s.x - item.x) >= 41 || item.h < s.h - 12 || item.h >= s.h + BODY) continue;
        if (item.kind === 'heart' && s.hearts === HEARTS) continue; // it waits until it is needed
        item.taken = true;
        if (item.kind === 'heart') s.hearts++;
        else if (item.kind === 'gem') s.gems++;
        else s.carrots++;
    }
}

function fight(s: Run, from: number): void {
    for (const [i, foe] of s.foes.entries()) {
        if (foe.beaten) continue;
        const post = POSTS[i];
        const t = s.time * 1.6 + i * 3;
        foe.x = post.x + Math.sin(t) * (post.h ? 53 : 91);
        foe.h = post.h + (post.fly ? Math.sin(t * 2) * 31 : 0);
        foe.left = Math.cos(t) < 0;
        const dx = foe.x - s.x,
            dy = s.h - foe.h;
        const stomp = s.vy < 0 && from >= foe.h + 61 && dy <= 61 && Math.abs(dx) < 55;
        const ahead = dx * s.facing;
        if (stomp || (s.hit > 0 && ahead >= -30 && ahead < 131 && dy < 70 && dy > -108)) {
            if (stomp) s.vy = BOUNCE;
            foe.beaten = true;
            s.kills++;
        } else if (!s.safe && Math.abs(dx) < 46 && dy < 57 && dy > -90) {
            s.hearts--;
            s.safe = SAFE_S;
            s.vy = 385;
            s.vx = -(Math.sign(dx) || s.facing) * 550;
            s.standing = null;
            if (!s.hearts) {
                s.phase = 'lost';
                return;
            }
        }
    }
}
