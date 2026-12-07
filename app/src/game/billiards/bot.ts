/**
 * Георги at the billiard table: for every ball he may hit and every pocket he finds the „ghost ball“
 * aim (where the cue ball must be at the moment of contact), keeps the ones with a clear path and a cut
 * under 75°, plays the best of them on a copy of the table (`simulate`: the physics is deterministic) at
 * two strengths and takes the shot that pots his balls without a foul. Then his hand shakes a little –
 * more on easy. Without any good shot he just hits one of his balls.
 */
import type { World } from '../physics';
import { foulOf, groupOf, type BallGroup, type ShotResult } from './rules';
import { POCKETS, TABLE, numberOf, simulate } from './table';

export interface BotShot {
    angle: number;
    speed: number;
}

/** How Георги plays on each level: his aim error (radians, ±) and how many candidates he tries. */
export const BOT_LEVELS: Record<string, { error: number; tries: number }> = {
    easy: { error: 0.06, tries: 6 },
    medium: { error: 0.022, tries: 10 },
    hard: { error: 0.007, tries: 16 },
};

interface Candidate extends BotShot {
    /** Geometric quality: straighter and shorter is better. */
    quality: number;
}

/** Distance from point p to segment a–b. */
function segmentDistance(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** How good a shot's outcome is for a shooter of `group`. */
export function scoreOf(result: ShotResult, group: BallGroup | null, mineLeft: number): number {
    const foul = foulOf(result, group, mineLeft);
    let score = foul ? -20 : 1;
    for (const n of result.pocketed) {
        if (n === 8) score += !foul && group !== null && mineLeft === 0 ? 200 : -200;
        else if (group === null || groupOf(n) === group) score += 10;
        else score -= 4;
    }
    return score;
}

/** Georgi's shot. `group` = his group (null: open table); `mineLeft` = his balls on the table. */
export function chooseShot(world: World, group: BallGroup | null, mineLeft: number, level: string, random: () => number): BotShot {
    const settings = BOT_LEVELS[level] ?? BOT_LEVELS.medium;
    const balls = world.bodies.filter((b) => b.tag === 'ball');
    const cue = balls.find((b) => numberOf(b) === 0);
    if (!cue) return { angle: -Math.PI / 2, speed: 800 };
    const targets = balls.filter((b) => {
        const n = numberOf(b);
        if (n <= 0) return false;
        if (group === null) return n !== 8;
        return mineLeft === 0 ? n === 8 : groupOf(n) === group;
    });
    const d = TABLE.ball * 2;
    const candidates: Candidate[] = [];
    for (const target of targets) {
        for (const pocket of POCKETS) {
            const toPocket = { x: pocket.x - target.x, y: pocket.y - target.y };
            const dist2 = Math.hypot(toPocket.x, toPocket.y);
            const ghost = { x: target.x - (toPocket.x / dist2) * d, y: target.y - (toPocket.y / dist2) * d };
            const aim = { x: ghost.x - cue.x, y: ghost.y - cue.y };
            const dist1 = Math.hypot(aim.x, aim.y);
            const cut = Math.acos(Math.max(-1, Math.min(1, (aim.x * toPocket.x + aim.y * toPocket.y) / (dist1 * dist2))));
            if (cut > (75 * Math.PI) / 180) continue;
            const blocked = balls.some((b) => b !== cue && b !== target && (segmentDistance(b, cue, ghost) < d - 1 || segmentDistance(b, target, pocket) < d - 1));
            if (blocked) continue;
            const speed = Math.min(TABLE.maxSpeed, 380 + (dist1 + dist2) * 1.5) / Math.max(0.45, Math.cos(cut));
            candidates.push({ angle: Math.atan2(aim.y, aim.x), speed: Math.min(TABLE.maxSpeed, speed), quality: Math.cos(cut) * 2 - (dist1 + dist2) / 600 });
        }
    }
    candidates.sort((a, b) => b.quality - a.quality);
    let best: BotShot | null = null;
    let bestScore = -Infinity;
    for (const c of candidates.slice(0, settings.tries)) {
        for (const k of [1, 1.25]) {
            const shot = { angle: c.angle, speed: Math.min(TABLE.maxSpeed, c.speed * k) };
            const score = scoreOf(simulate(world, shot.angle, shot.speed), group, mineLeft) + c.quality;
            if (score > bestScore) {
                bestScore = score;
                best = shot;
            }
        }
    }
    if (!best) {
        // nothing clean: hit the nearest ball he may hit, firmly
        const near = [...targets].sort((a, b) => Math.hypot(a.x - cue.x, a.y - cue.y) - Math.hypot(b.x - cue.x, b.y - cue.y))[0];
        best = near ? { angle: Math.atan2(near.y - cue.y, near.x - cue.x), speed: 900 } : { angle: -Math.PI / 2, speed: 900 };
    }
    return { angle: best.angle + (random() - 0.5) * 2 * settings.error, speed: best.speed };
}
