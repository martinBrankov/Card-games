import { attached, entrance, grip, swim, swimLimit } from './traversal';
import { fire, projectiles } from './arsenal';
import type { RabbitRun, RabbitWeapon } from '../../components';
import { COURSE, canyon, GEMS, CARROTS, ENEMIES, doors, route, RELICS } from './level';

export type Press = RabbitWeapon | 'inspect' | 'start' | 'bag' | 'jump' | 'drop' | 'hit';
/** What is held down: the direction and the hit button. */
export interface Held {
    dir: number;
    hit: boolean;
    down?: boolean;
    up?: boolean;
}

/** One run through the forest: what the view draws, and what only the rules need. */
export interface Run extends RabbitRun {
    held: Held;
    boost: number;
    posts: ReturnType<typeof route>['posts'];
    forest?: ReturnType<typeof route>;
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

export const HEARTS = 2;
const STEP_S = 1 / 120;
const SPEED = 374;
const GRAVITY = 1770;
const JUMP = 812;
const BOUNCE = 550;
export const HIT_S = 0.21;
const COOL_S = 0.35;
const SAFE_S = 1.6;
const BODY = 106;

export function fresh(level = 1, testing = false): Run {
    const start = route(level, -1);
    return {
        totals: { carrots: CARROTS, gems: GEMS, kills: ENEMIES, end: COURSE.end },
        refill: { sling: 6, blaster: 9, bomb: 2, grenade: 3 },
        passage: undefined, checkpoint: undefined, swing: undefined, entrance: -1, mapOpen: false, testing, completed: 0, ammo: { sling: 12, blaster: 18, bomb: 3, grenade: 5 }, weapon: 'bolt', shots: [], scuba: false, bagOpen: false, boost: 0,
        takeoff: 0, airJump: false, swimming: false, gliding: false, climbing: false,
        phase: 'playing', time: 0, x: COURSE.start, h: 0, vx: 0, vy: 0, facing: 1, standing: 0, hearts: 1, charge: { glide: 10, climb: 10, swing: 10, dive: 36 },
        carrots: 0, gems: 0, kills: 0, safe: 0, hurt: 0, hit: 0, cool: 0, grace: 0, jumpWish: 0, hitWish: 0, jumps: 0, swings: 0,
        held: { dir: 0, hit: false }, level, coins: 0, relics: [], ...doors(start.pads), crouching: false,
        forest: undefined, ...start,
    };
}

/** Pause and back; a finished run stays finished. */
export function pause(s: Run): Run {
    if (s.phase === 'pause') return { ...s, phase: 'playing' };
    if (s.phase !== 'playing') return s;
    return { ...s, phase: 'pause', bagOpen: false, held: { dir: 0, hit: false }, jumpWish: 0, hitWish: 0 };
}

export const hold = (s: Run, held: Held): Run => (s.phase === 'playing' ? { ...s, held } : s);

export function press(s: Run, key: Press): Run {
    if (s.mapOpen) return key === 'start' ? { ...s, mapOpen: false } : s;
    if (key === 'start' || s.phase !== 'playing' || s.passage) return s;
    if (key === 'inspect') {
        if (!s.testing || s.bagOpen) return s;
        if (s.room >= 0) return { ...s, ...enter(-1) };
        // Visit the equipment entrance first, then the five relics and the end gate.
        const next = [5, 0, 1, 2, 3, 4].find(i => s.doors[i] > s.x + 57
            && (i === 5 ? !s.scuba : !s.relics.includes(i)));
        const x = next === undefined ? (s.x >= s.end - 200 ? COURSE.start : s.end - 110) : s.doors[next];
        const h = next === undefined ? 0 : s.doorHeights[next];
        const moved: Run = { ...s, ...enter(-1), passage: undefined, x, h, standing: h,
            scuba: s.scuba || next === 4,
            held: { dir: 0, hit: false }, facing: 1, takeoff: 0 };
        moved.entrance = entrance(moved);
        return moved;
    }
    if (key === 'bag') return { ...s, bagOpen: !s.bagOpen, held: { dir: 0, hit: false } };
    if (key !== 'jump' && key !== 'drop' && key !== 'hit') return { ...s, weapon: key, bagOpen: false, hit: 0, hitWish: 0 };
    if (s.bagOpen) return s;
    if (key === 'jump') return grip(s) ?? { ...s, jumpWish: 0.15 };
    const room = entrance(s);
    if (room >= 0 && key === 'hit') return { ...s, ...enter(room), entrance: -1 };
    if (key === 'hit') return { ...s, hitWish: 0.12 };
    if (s.swimming || s.climbing) return s;
    if (s.swing) return { ...s, swing: undefined, vy: -100 };
    // Down: through the ledge, or faster to the ground.
    return s.h > 0 ? { ...s, standing: null, grace: 0, h: Math.max(0, s.h - 2), vy: -500 } : s;
}

/** Short steps, so a slow frame cannot skip a ledge or an enemy. */
export function tick(before: Run, dt: number): Run {
    if (before.mapOpen || before.phase !== 'playing' || before.bagOpen || dt <= 0) return before;
    const s: Run = { ...before, ammo: { ...before.ammo }, charge: { ...before.charge }, shots: before.shots.map(o => ({ ...o })), items: before.items.map((i) => ({ ...i })), foes: before.foes.map((f) => ({ ...f })) };
    for (let left = dt; left > 1e-9 && s.phase === 'playing'; left -= STEP_S) step(s, Math.min(left, STEP_S));
    s.entrance = entrance(s);
    return s;
}

const PASSAGE_S = 0.9;

function enter(to: number | 'finish') {
    // Let the relic reach its slot before the whiteout begins.
    const progress = to === -1 ? -0.65 / PASSAGE_S : 0;
    return { passage: { to, progress }, swimming: false, climbing: false, airJump: false, gliding: false, swing: undefined, shots: [], boost: 0, hurt: 0, vx: 0, vy: 0, hit: 0, crouching: false, jumpWish: 0, hitWish: 0 };
}

function cross(s: Run, dt: number) {
    const { to, progress } = s.passage!;
    const next = progress + dt / PASSAGE_S;
    if (progress < 0.5 && next >= 0.5) {
        if (to === -1 && s.forest) {
            Object.assign(s, s.forest, {
                items: s.forest.items.map(item => ({ ...item })), foes: s.forest.foes.map(foe => ({ ...foe })),
                forest: undefined, x: s.doors[s.room], h: s.doorHeights[s.room], standing: s.doorHeights[s.room], safe: SAFE_S,
            });
        } else if (typeof to === 'number' && to >= 0) {
            const { end, pads, posts, foes, items, zones } = s;
            Object.assign(s, route(s.level, to), { forest: { room: -1, end, pads, posts, foes, items, zones }, x: COURSE.start, h: 0, standing: 0, safe: 1 });
        }
    }
    if (progress < 0.5 && next >= 0.5 && to !== 'finish') s.checkpoint = { x: s.x, h: s.h, time: s.time };
    s.passage = next < 1 ? { to, progress: next } : undefined;
    if (!s.passage && to === 'finish') s.phase = 'won';
}

function step(s: Run, dt: number): void {
    s.time += dt;
    if (s.passage) return cross(s, dt);
    for (const key of ['safe', 'hurt', 'hit', 'cool'] as const) s[key] = Math.max(0, s[key] - dt);
    const from = s.h;
    if (!attached(s, dt)) {
        walk(s, dt);
        if (!swim(s, dt)) fall(s, dt);
    }
    const atAir = s.h < -225 && s.zones.some(z => z.kind === 'lake' && s.x > z.x + 650 && s.x <= z.x + 1210 && s.h >= z.floor - 94);
    for (const skill of ['glide', 'climb', 'swing', 'dive'] as const) {
        const left = s.charge[skill];
        if (left < 0) {
            s.charge[skill] = left + dt >= -1e-8 ? (skill === 'dive' ? 36 : 10) : left + dt;
            continue;
        }
        const active = skill === 'glide' ? s.gliding : skill === 'climb' ? s.climbing
            : skill === 'swing' ? !!s.swing : s.scuba && s.swimming && s.h < -100 && !atAir;
        if (!active) {
            // Breathe at the surface between dives. A completely empty tank still has its cooldown.
            if (skill === 'dive' && s.scuba && (s.h >= -100 || atAir)) s.charge.dive = Math.min(36, left + dt);
            continue;
        }
        if ((s.charge[skill] -= dt) > 1e-8) continue;
        s.charge[skill] = -60;
        if (skill === 'swing') s.swing = undefined;
        if (skill === 'climb') s.climbing = false;
        if (skill === 'glide') s.gliding = false;
    }
    projectiles(s, dt);
    if (s.phase !== 'playing') return;
    collect(s);
    if (s.room >= 0 && s.h >= -100 && (s.relics.includes(s.room) || (s.room === 5 && s.scuba)) && s.forest) {
        Object.assign(s, enter(-1));
        return;
    }
    fight(s, from);
    if (s.phase === 'playing' && s.room < 0 && (s.testing || s.relics.length === RELICS.length) && s.x >= s.end - 18 && s.h < 140) {
        Object.assign(s, enter('finish'));
    }
}

function walk(s: Run, dt: number): void {
    const tunnel = s.zones.find(z => z.kind === 'tunnel' && Math.abs(z.x - s.x) < 147);
    const inside = !!tunnel && s.h < tunnel.h;
    s.crouching = inside || (!!s.held.down && s.standing === 0 && s.jumpWish <= 0);
    const dir = s.held.dir;
    if (dir) s.facing = Math.sign(dir);
    const gap = canyon(s.level);
    const towardGap = Math.sign(gap.x - s.x) === (dir || s.facing);
    const overGap = Math.abs(s.x - gap.x) < gap.radius;
    const crossing = s.room < 0 && (overGap || (towardGap && Math.abs(s.x - gap.x) < gap.radius + 205));
    s.gliding = crossing && s.charge.glide > 0 && s.h >= 0 && !!s.held.up && s.airJump && s.vy < 0 && !s.held.down && !s.swimming;
    s.boost = Math.max(0, s.boost - dt);
    const speed = s.crouching ? 135 : s.swimming ? 210 : s.gliding ? 485 : SPEED;
    if (!s.boost) s.vx += ((s.gliding ? dir || s.facing : dir) * speed - s.vx) * Math.min(1, dt * 19);
    const next = swimLimit(s, s.x + s.vx * dt);
    if (s.room < 0 && Math.abs(next - gap.x) < gap.radius && Math.abs(s.x - gap.x) >= gap.radius) {
        s.takeoff = Math.sign(s.x - gap.x);
    }
    if (s.h >= 0 && s.h < 78 && !s.crouching && s.zones.some(z => z.kind === 'tunnel' && Math.abs(next - z.x) < 147)) s.vx = 0;
    else if (s.room < 0 && s.h < 0 && Math.abs(s.x - gap.x) < gap.radius) {
        s.x = Math.max(gap.x - gap.radius + 1, Math.min(gap.x + gap.radius - 1, next));
    } else s.x = next;
    s.jumpWish -= dt;
    s.hitWish -= dt;
    s.grace = s.standing !== null || s.swimming ? 0.09 : s.grace - dt;
    if (s.jumpWish > 0 && s.h >= -100 && !inside && (s.grace > 0 || !s.airJump)) {
        s.airJump = s.grace <= 0;
        s.vy = s.airJump ? JUMP * 0.92 : JUMP;
        s.standing = null;
        s.grace = s.jumpWish = 0;
        s.jumps++;
    }
    if ((s.hitWish > 0 || s.held.hit) && !s.cool && entrance(s) < 0 && (s.weapon === 'bolt' || s.ammo[s.weapon] > 0)) {
        s.hitWish = 0;
        s.hit = HIT_S;
        s.cool = COOL_S;
        s.swings++;
        fire(s);
    }
}

function fall(s: Run, dt: number): void {
    const gap = canyon(s.level);
    const from = s.h;
    s.vy -= GRAVITY * dt;
    if (s.gliding) s.vy = Math.max(-74, s.vy);
    s.h += s.vy * dt;
    s.standing = null;
    if (s.room < 0 && Math.abs(s.x - gap.x) < gap.radius) {
        if (s.h < gap.h) {
            if (!s.testing) s.hearts--;
            s.x = gap.x + (s.takeoff || -1) * (gap.radius + 165);
            s.h = s.standing = s.vx = s.vy = 0;
            s.gliding = s.airJump = false;
            s.safe = SAFE_S;
            s.hurt = s.testing ? 0 : 0.4;
            if (!s.hearts) s.phase = 'lost';
        }
        return;
    }
    if (s.vy > 0) return;
    const pad = s.pads.find((p) => Math.abs(s.x - p.x) < p.w * 0.47 && from >= p.h && s.h <= p.h);
    const roof = s.zones.some(z => z.kind === 'tunnel' && Math.abs(z.x - s.x) < 147 && from >= 145 && s.h <= 145);
    const floor = roof ? Math.max(145, pad?.h ?? 0) : pad ? pad.h : s.h <= 0 ? 0 : null;
    if (floor === null) return;
    s.standing = s.h = floor;
    s.airJump = s.gliding = false;
    s.vy = 0;
}

function collect(s: Run): void {
    for (const item of s.items) {
        if (item.taken || Math.abs(s.x - item.x) >= 41 || item.h < s.h - 12 || item.h >= s.h + BODY) continue;
        if (item.underwater && (!s.scuba || !s.swimming)) continue;
        if (item.kind === 'heart' && s.hearts === HEARTS) continue; // it waits until it is needed
        item.taken = true;
        if (item.kind === 'chest') {
            item.openedAt = s.time;
            for (const key of Object.keys(s.refill) as (keyof Run['refill'])[]) s.ammo[key] += s.refill[key];
        } else if (item.kind === 'tank') {
            s.scuba = true;
            item.openedAt = s.time;
        }
        else if (item.kind === 'heart') s.hearts++;
        else if (item.kind === 'gem') s.gems++;
        else if (item.kind === 'coin') s.coins++;
        else if (item.kind === 'carrot') s.carrots++;
        else s.relics = [...s.relics, s.room];
    }
}

function fight(s: Run, from: number): void {
    for (const [i, foe] of s.foes.entries()) {
        if (foe.beaten) continue;
        const post = s.posts[i];
        const t = s.time * (1.6 + Math.min(1, (s.level - 1) * 0.12)) + i * 3;
        const stride = s.level === 4 ? Math.tanh(2.2 * Math.sin(t)) : Math.sin(t);
        const flap = s.level === 5 ? Math.sin(t * 3) * 48 : Math.sin(t * 2) * 31;
        const hop = s.level === 2 ? Math.max(0, Math.sin(t * 2)) * 34 : 0;
        foe.x = post.x + stride * (post.h ? 53 : s.level === 3 ? 121 : 91);
        foe.h = post.h + (post.fly ? flap : hop);
        foe.left = Math.cos(t) < 0;
        if (foe.repel) {
            const age = s.time - foe.repel.time;
            if (age < 1.15) {
                const push = Math.min(1, age / 0.21) * Math.min(1, (1.15 - age) / 0.65);
                foe.x = Math.min(s.end, Math.max(32, foe.x + foe.repel.dir * 198 * push));
                foe.h += Math.sin(Math.min(1, age / 0.52) * Math.PI) * 62;
                foe.left = foe.repel.dir > 0;
                continue;
            }
            foe.repel = undefined;
        }
        const dx = foe.x - s.x,
            dy = s.h - foe.h;
        const stomp = s.vy < 0 && from >= foe.h + 61 && dy <= 61 && Math.abs(dx) < 55;
        const ahead = dx * s.facing;
        if (s.weapon === 'bolt' && s.hit > 0 && ahead >= -30 && ahead < 131 && dy < 70 && dy > -108) {
            foe.repel = { time: s.time, dir: s.facing };
        } else if (stomp) {
            s.vy = BOUNCE;
            foe.beaten = true;
            foe.defeatedAt = s.time;
            s.kills++;
        } else if (!s.testing && !s.safe && Math.abs(dx) < 46 && dy < 57 && dy > (s.crouching ? -48 : -90)) {
            s.hearts--;
            s.swing = undefined;
            s.climbing = false;
            s.hurt = 0.44;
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
