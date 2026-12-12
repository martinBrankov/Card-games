/**
 * Rules of „Дузпи“: a penalty shoot-out against the bot – five kicks each, taken in turns (the player first),
 * over early when one side cannot catch up, then sudden death in pairs. A kick is a point on the goal's plane (in
 * metres: x across from the middle, y up from the grass); a keeper starts in the middle, reacts, dives at his speed
 * and saves what he reaches. All pure (a seeded random).
 */

export const GOAL = { half: 3.66, height: 2.44 };
/** The keeper's middle at the start, his reach round his middle and the post's thickness, m. */
export const KEEPER = { x: 0, y: 1.0, reach: 1.05 };
export const POST = 0.12;
export const KICKS = 5;

export interface Level {
    /** The bot keeper: reaction (s), dive speed (m/s), how often he reads the kick's side. */
    reaction: number;
    speed: number;
    reads: number;
    /** The bot taker: how far into the corners he aims (0–1) and how often he misses the target. */
    corners: number;
    misses: number;
    /** The player as keeper dives this fast (m/s). */
    playerSpeed: number;
}

export const LEVELS: Record<string, Level> = {
    easy: { reaction: 0.3, speed: 5.2, reads: 0.3, corners: 0.55, misses: 0.12, playerSpeed: 6.5 },
    medium: { reaction: 0.25, speed: 5.5, reads: 0.4, corners: 0.75, misses: 0.08, playerSpeed: 5.8 },
    hard: { reaction: 0.2, speed: 5.9, reads: 0.5, corners: 0.9, misses: 0.05, playerSpeed: 5.2 },
};

export interface Point {
    x: number;
    y: number;
}

export type Outcome = 'goal' | 'saved' | 'wide' | 'over' | 'post';

/** The flight time of a kick of `power` (0–1), s. */
export const flightOf = (power: number): number => 0.9 - 0.45 * Math.max(0, Math.min(1, power));

/** How far a kick of `power` may stray, m (a full blast is wild). */
export const spreadOf = (power: number): number => 0.15 + Math.max(0, power - 0.6) * 2.4;

/** Where the keeper is when the ball arrives: from the middle towards his dive point, as far as he gets. */
export function keeperAt(dive: Point | null, start: number, flight: number, speed: number): Point {
    if (!dive) return { x: KEEPER.x, y: KEEPER.y };
    const dx = dive.x - KEEPER.x;
    const dy = dive.y - KEEPER.y;
    const d = Math.hypot(dx, dy);
    const go = Math.min(d, speed * Math.max(0, flight - start));
    return d > 0 ? { x: KEEPER.x + (dx / d) * go, y: KEEPER.y + (dy / d) * go } : { x: KEEPER.x, y: KEEPER.y };
}

/** What a kick at `ball` does against a keeper at `keeper`. */
export function outcome(ball: Point, keeper: Point): Outcome {
    const side = Math.abs(ball.x);
    if (ball.y > GOAL.height + POST) return 'over';
    if (side > GOAL.half + POST) return 'wide';
    if (Math.abs(side - GOAL.half) <= POST || Math.abs(ball.y - GOAL.height) <= POST) return 'post';
    if (Math.hypot(ball.x - keeper.x, ball.y - keeper.y) <= KEEPER.reach) return 'saved';
    return 'goal';
}

/** The shoot-out is decided: one side cannot catch up in the five; after five each, a pair that differs. */
export function decided(player: boolean[], bot: boolean[]): 'player' | 'bot' | null {
    const p = player.filter(Boolean).length;
    const b = bot.filter(Boolean).length;
    if (player.length <= KICKS && bot.length <= KICKS) {
        const pLeft = KICKS - player.length;
        const bLeft = KICKS - bot.length;
        if (p > b + bLeft) return 'player';
        if (b > p + pLeft) return 'bot';
        return null;
    }
    // sudden death: after each full pair
    if (player.length === bot.length && p !== b) return p > b ? 'player' : 'bot';
    return null;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}

/** A seeded random in [0, 1) and the next seed, `n` at a time. */
export function randoms(seed: number, n: number): { values: number[]; seed: number } {
    const values: number[] = [];
    let s = seed;
    for (let k = 0; k < n; k++) {
        const r = nextRandom(s);
        values.push(r.value);
        s = r.seed;
    }
    return { values, seed: s };
}
