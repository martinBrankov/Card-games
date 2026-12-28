import { applyStep, count, legalPlays, other, pips, type Position, type Side, type Step } from './rules';

/**
 * The tabla bot: tries every legal way to play the roll and keeps the position it likes best
 * (race, safe checkers, made points, a prime, hitting); doubles and takes by the race and blots.
 */

/** How the position looks for `side` (bigger = better). */
export function evaluate(pos: Position, side: Side): number {
    const enemy = other(side);
    let score = (pips(pos, enemy) - pips(pos, side)) * 1.0;
    score += (pos.off[side] - pos.off[enemy]) * 6;
    score += (pos.bar[enemy] - pos.bar[side]) * 12;
    const enemyFar = farthest(pos, enemy);
    let run = 0;
    for (let p = 1; p <= 24; p++) {
        const mine = count(pos, p, side);
        if (pos.variant === 'dilbara') {
            if (mine) score += 2;
            continue;
        }
        if (pos.pinned?.[p]) score += mine ? 14 : -14;
        const home = side === 'w' ? p <= 6 : p >= 19;
        if (mine >= 2) {
            score += home ? 6 : 3;
            run++;
            if (run >= 3) score += run * 2; // a prime blocks
        } else run = 0;
        if (mine === 1 && exposed(p, side, enemyFar)) {
            // a lone checker the enemy can still reach: worse the deeper it is
            const depth = side === 'w' ? 25 - p : p;
            score -= 6 + depth * 0.4;
        }
        if (mine > 4) score -= (mine - 4) * 2; // too many on one point
    }
    return score;
}

/** The farthest-back enemy checker (it can still hit anything ahead of it). */
function farthest(pos: Position, side: Side): number {
    if (pos.bar[side]) return side === 'w' ? 25 : 0;
    for (let i = 24; i >= 1; i--) {
        const p = side === 'w' ? i : 25 - i;
        if (count(pos, p, side)) return p;
    }
    return side === 'w' ? 0 : 25;
}

function exposed(point: number, side: Side, enemyFarthest: number): boolean {
    // white is hit by black checkers below it; black by white checkers above it
    return side === 'w' ? enemyFarthest < point : enemyFarthest > point;
}

/** The bot's play for the roll (empty when it cannot move). */
export function choosePlay(pos: Position, side: Side, dice: readonly number[], random: () => number = Math.random): Step[] {
    const plays = legalPlays(pos, side, dice);
    let best: Step[][] = [];
    let bestScore = -Infinity;
    for (const play of plays) {
        const after = play.reduce((p, s) => applyStep(p, side, s), pos);
        const score = evaluate(after, side) + play.filter((s) => s.hit).length * 4;
        if (score > bestScore + 0.01) {
            best = [play];
            bestScore = score;
        } else if (Math.abs(score - bestScore) <= 0.01) best.push(play);
    }
    return best[Math.floor(random() * best.length)] ?? [];
}

/** Race lead of `side` as a part of its own pips (0.1 = 10 % ahead). */
function lead(pos: Position, side: Side): number {
    const mine = pips(pos, side);
    return (pips(pos, other(side)) - mine) / Math.max(mine, 1);
}

/** Does the bot (`side`) offer a double before its roll? */
export function wantsToDouble(pos: Position, side: Side): boolean {
    return lead(pos, side) >= 0.12 && pos.bar[side] === 0;
}

/** Does the bot (`side`) take a double offered to it? */
export function takesDouble(pos: Position, side: Side): boolean {
    return lead(pos, side) >= -0.18;
}
