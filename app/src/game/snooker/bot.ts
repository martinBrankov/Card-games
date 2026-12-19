/**
 * Георги at the snooker table: for every ball on and every pocket he finds the „ghost ball“ aim, keeps the ones with
 * a clear path and a cut under 70°, plays the best of them on a copy of the table (`simulate`: the physics is
 * deterministic) at two strengths and takes the shot worth the most without a foul (with any colour on he goes for
 * the dearest one he can pot). Then his hand shakes a little – more on easy. Without a pot he rolls the cue ball
 * softly onto a ball on he can see.
 */
import type { World } from '../physics';
import { segmentDistance } from '../cue-kit/table';
import { colourOf, isOn, isRed, judge, type On } from './rules';
import { POCKETS, TABLE, numberOf, simulate } from './table';

export interface BotShot {
    angle: number;
    speed: number;
}

/** How Георги plays: his aim error (radians, ±) and how many candidates he tries. Snooker pockets are tight, so he aims finer than at billiards. */
export const BOT_LEVELS: Record<'easy' | 'medium' | 'hard', { error: number; tries: number }> = {
    easy: { error: 0.03, tries: 6 },
    medium: { error: 0.011, tries: 10 },
    hard: { error: 0.004, tries: 16 },
};

interface Candidate extends BotShot {
    /** Geometric quality: straighter and shorter is better. */
    quality: number;
}

/** May `ball` be aimed at with `on` (with any colour on: every colour)? */
function target(ball: number, on: On): boolean {
    if (ball <= 0) return false;
    if (on === 'red') return isRed(ball);
    if (on === 'colour') return colourOf(ball) !== null;
    return isOn(ball, on, null);
}

/** How good a shot's outcome is: the points of a clean pot, a foul's penalty against him. */
export function scoreOf(on: On, result: Parameters<typeof judge>[1]): number {
    const verdict = judge(on, result);
    if (verdict.foul) return -10 - verdict.penalty * 4;
    return verdict.points > 0 ? 20 + verdict.points * 6 : 1;
}

/** Георги's shot with `on` as his ball on. */
export function chooseShot(world: World, on: On, level: 'easy' | 'medium' | 'hard', random: () => number): BotShot {
    const settings = BOT_LEVELS[level] ?? BOT_LEVELS.medium;
    const balls = world.bodies.filter((b) => b.tag === 'ball');
    const cue = balls.find((b) => numberOf(b) === 0);
    if (!cue) return { angle: -Math.PI / 2, speed: 700 };
    const targets = balls.filter((b) => target(numberOf(b), on));
    const d = TABLE.ball * 2;
    const candidates: Candidate[] = [];
    for (const ball of targets) {
        for (const pocket of POCKETS) {
            const toPocket = { x: pocket.x - ball.x, y: pocket.y - ball.y };
            const dist2 = Math.hypot(toPocket.x, toPocket.y);
            const ghost = { x: ball.x - (toPocket.x / dist2) * d, y: ball.y - (toPocket.y / dist2) * d };
            const aim = { x: ghost.x - cue.x, y: ghost.y - cue.y };
            const dist1 = Math.hypot(aim.x, aim.y);
            const cut = Math.acos(Math.max(-1, Math.min(1, (aim.x * toPocket.x + aim.y * toPocket.y) / (dist1 * dist2))));
            if (cut > (70 * Math.PI) / 180) continue;
            const blocked = balls.some((b) => b !== cue && b !== ball && (segmentDistance(b, cue, ghost) < d - 0.5 || segmentDistance(b, ball, pocket) < d - 0.5));
            if (blocked) continue;
            const speed = Math.min(TABLE.maxSpeed, 320 + (dist1 + dist2) * 1.4) / Math.max(0.45, Math.cos(cut));
            const worth = colourOf(numberOf(ball)) ? 0.15 * (numberOf(ball) - 15) : 0;
            candidates.push({ angle: Math.atan2(aim.y, aim.x), speed: Math.min(TABLE.maxSpeed, speed), quality: Math.cos(cut) * 2 - (dist1 + dist2) / 600 + worth });
        }
    }
    candidates.sort((a, b) => b.quality - a.quality);
    let best: BotShot | null = null;
    let bestScore = -Infinity;
    for (const c of candidates.slice(0, settings.tries)) {
        for (const k of [1, 1.25]) {
            const shot = { angle: c.angle, speed: Math.min(TABLE.maxSpeed, c.speed * k) };
            const score = scoreOf(on, simulate(world, shot.angle, shot.speed)) + c.quality;
            if (score > bestScore) {
                bestScore = score;
                best = shot;
            }
        }
    }
    if (!best || bestScore < 10) best = rollUp(world, cue, targets, on) ?? best;
    if (!best) best = { angle: -Math.PI / 2, speed: 700 };
    return { angle: best.angle + (random() - 0.5) * 2 * settings.error, speed: best.speed };
}

/** No pot: a soft shot straight at a ball on with nothing in the way (nearest first), tried on the copy so it is no foul. */
function rollUp(world: World, cue: { x: number; y: number }, targets: { x: number; y: number }[], on: On): BotShot | null {
    const d = TABLE.ball * 2;
    const others = world.bodies.filter((b) => b.tag === 'ball' && numberOf(b) !== 0);
    const clear = [...targets]
        .filter((t) => others.every((b) => b === t || segmentDistance(b, cue, t) >= d - 0.5))
        .sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y));
    let fallback: BotShot | null = null;
    for (const t of clear.slice(0, 4)) {
        const dist = Math.hypot(t.x - cue.x, t.y - cue.y);
        const shot = { angle: Math.atan2(t.y - cue.y, t.x - cue.x), speed: Math.min(TABLE.maxSpeed, 420 + dist * 1.2) };
        fallback ??= shot;
        if (scoreOf(on, simulate(world, shot.angle, shot.speed)) >= 0) return shot;
    }
    if (fallback) return fallback;
    const near = [...targets].sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))[0];
    return near ? { angle: Math.atan2(near.y - cue.y, near.x - cue.x), speed: 800 } : null;
}
