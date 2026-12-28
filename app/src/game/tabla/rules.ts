/**
 * Tabla (backgammon) rules as pure functions: the position, every legal way to play a roll,
 * the bar, bearing off, how a game ends and how much it is worth. No state, no drawing.
 *
 * Points are numbered from the player's (white's) side: 1 … 24. White moves 24 → 1 and bears
 * off past 1; black moves 1 → 24 and bears off past 24. White's home is 1 – 6, black's 19 – 24.
 */

export type Side = 'w' | 'b';
/** A checker comes from a point or the bar, goes to a point or off. */
export type From = number | 'bar';
export type To = number | 'off';

export type Variant = 'classic' | 'hyper' | 'nack';
export function variantOf(value: unknown): Variant {
    return value === 'hyper' || value === 'nack' ? value : 'classic';
}

export interface Position {
    checkers?: number;
    /** Index 1 … 24: + white checkers, − black checkers (index 0 and 25 unused). */
    points: number[];
    bar: Record<Side, number>;
    off: Record<Side, number>;
}

export interface Step {
    from: From;
    to: To;
    die: number;
    /** A lone enemy checker was hit (it goes to the bar). */
    hit: boolean;
}

export const CHECKERS = 15;

export function other(side: Side): Side {
    return side === 'w' ? 'b' : 'w';
}

/** The standard start: white 2 on 24, 5 on 13, 3 on 8, 5 on 6; black the mirror. */
export function initialPosition(variant: Variant = 'classic'): Position {
    const points = Array(26).fill(0);
    const layout = variant === 'hyper' ? [[24,1],[23,1],[22,1]]
        : variant === 'nack' ? [[24,2],[23,2],[13,4],[8,3],[6,4]]
        : [[24,2],[13,5],[8,3],[6,5]];
    for (const [p, n] of layout) {
        points[p] = n;
        points[25 - p] = -n;
    }
    return { ...(variant === 'hyper' ? { checkers: 3 } : {}), points, bar: { w: 0, b: 0 }, off: { w: 0, b: 0 } };
}

/** Checkers of `side` on a point. */
export function count(pos: Position, point: number, side: Side): number {
    const n = pos.points[point];
    return side === 'w' ? Math.max(0, n) : Math.max(0, -n);
}

/** Where a checker of `side` lands moving `die` from `from` (a point number, 0 / 25 = off board). */
function target(from: From, die: number, side: Side): number {
    if (from === 'bar') return side === 'w' ? 25 - die : die;
    return side === 'w' ? from - die : from + die;
}

/** Where a checker would land with `die`, legal or not: a point 1 … 24, or 'off' past the board. */
export function landing(from: From, die: number, side: Side): To {
    const to = target(from, die, side);
    return to >= 1 && to <= 24 ? to : 'off';
}

/** All of `side`'s checkers are in its home board (or off): it may bear off. */
export function allHome(pos: Position, side: Side): boolean {
    if (pos.bar[side]) return false;
    for (let p = 1; p <= 24; p++) {
        const home = side === 'w' ? p <= 6 : p >= 19;
        if (!home && count(pos, p, side)) return false;
    }
    return true;
}

/** Distance of a point from bearing off (1 … 24) for `side`. */
function distance(point: number, side: Side): number {
    return side === 'w' ? point : 25 - point;
}

/** Every single move of one checker with one die. */
export function singleMoves(pos: Position, side: Side, die: number): Step[] {
    const enemy = other(side);
    const out: Step[] = [];
    const sources: From[] = pos.bar[side] ? ['bar'] : [];
    if (!pos.bar[side]) for (let p = 1; p <= 24; p++) if (count(pos, p, side)) sources.push(p);
    const home = allHome(pos, side);
    for (const from of sources) {
        const to = target(from, die, side);
        if (to >= 1 && to <= 24) {
            const blockers = count(pos, to, enemy);
            if (blockers <= 1) out.push({ from, to, die, hit: blockers === 1 });
        } else if (home && from !== 'bar') {
            // bearing off: exactly, or with a bigger die from the farthest checker
            const d = distance(from, side);
            const farther = Array.from({ length: 24 }, (_, i) => i + 1).some((p) => count(pos, p, side) && distance(p, side) > d);
            if (d === die || (d < die && !farther)) out.push({ from, to: 'off', die, hit: false });
        }
    }
    return out;
}

/** The position after one move. */
export function applyStep(pos: Position, side: Side, s: Step): Position {
    const points = [...pos.points];
    const bar = { ...pos.bar };
    const off = { ...pos.off };
    const sign = side === 'w' ? 1 : -1;
    if (s.from === 'bar') bar[side]--;
    else points[s.from] -= sign;
    if (s.to === 'off') off[side]++;
    else {
        if (s.hit) {
            points[s.to] = 0;
            bar[other(side)]++;
        }
        points[s.to] += sign;
    }
    return { ...pos, points, bar, off };
}

/** The dice to play: a double is played four times. */
export function diceToPlay(dice: readonly [number, number]): number[] {
    return dice[0] === dice[1] ? [dice[0], dice[0], dice[0], dice[0]] : [...dice];
}

/**
 * Every legal way to play the roll: as many dice as possible; if only one die can be played,
 * the bigger one when it can. Each play is a list of steps (equal results counted once).
 */
export function legalPlays(pos: Position, side: Side, dice: readonly number[]): Step[][] {
    const plays: Step[][] = [];
    const seen = new Set<string>();
    const walk = (p: Position, left: number[], done: Step[]) => {
        let moved = false;
        for (const die of [...new Set(left)]) {
            for (const s of singleMoves(p, side, die)) {
                moved = true;
                const rest = [...left];
                rest.splice(rest.indexOf(die), 1);
                walk(applyStep(p, side, s), rest, [...done, s]);
            }
        }
        if (!moved) {
            const key = `${positionKey(p)}|${done.length}`;
            if (!seen.has(key)) {
                seen.add(key);
                plays.push(done);
            }
        }
    };
    walk(pos, [...dice], []);
    const most = Math.max(...plays.map((p) => p.length));
    let best = plays.filter((p) => p.length === most);
    if (most === 1 && dice.length === 2 && dice[0] !== dice[1]) {
        const high = Math.max(...dice);
        if (best.some((p) => p[0].die === high)) best = best.filter((p) => p[0].die === high);
    }
    return most === 0 ? [[]] : best;
}

/**
 * Moves allowed now, after `done` of this turn: every step after which the roll can still be played as far as the
 * rules ask (as many dice as possible; with only one die, the bigger one when it can). Any order counts: with 3-5
 * the 5 may go first even where 3 then 5 ends the same (`legalPlays` keeps one play per result).
 */
export function nextSteps(pos: Position, side: Side, dice: readonly number[], done: readonly Step[]): Step[] {
    const plays = legalPlays(pos, side, dice);
    const most = plays[0].length;
    if (done.length >= most) return [];
    let p = pos;
    const left = [...dice];
    for (const s of done) {
        p = applyStep(p, side, s);
        left.splice(left.indexOf(s.die), 1);
    }
    // a single die to play: only the dice the legal plays start with (the bigger one when it can)
    const allowed = most === 1 ? new Set(plays.map((play) => play[0].die)) : null;
    const out: Step[] = [];
    for (const die of [...new Set(left)]) {
        if (allowed && !allowed.has(die)) continue;
        const rest = [...left];
        rest.splice(rest.indexOf(die), 1);
        for (const s of singleMoves(p, side, die)) if (done.length + 1 + depth(applyStep(p, side, s), side, rest) >= most) out.push(s);
    }
    return out;
}

/** How many of `left` can still be played from `pos` (stops at all of them). */
function depth(pos: Position, side: Side, left: readonly number[]): number {
    let best = 0;
    for (const die of [...new Set(left)]) {
        const rest = [...left];
        rest.splice(rest.indexOf(die), 1);
        for (const s of singleMoves(pos, side, die)) {
            best = Math.max(best, 1 + depth(applyStep(pos, side, s), side, rest));
            if (best === left.length) return best;
        }
    }
    return best;
}

/** Is `done` a whole legal play (the turn can be ended)? */
export function playComplete(pos: Position, side: Side, dice: readonly number[], done: readonly Step[]): boolean {
    const plays = legalPlays(pos, side, dice);
    return plays[0].length === done.length;
}

export function positionKey(pos: Position): string {
    return `${pos.points.join(',')}|${pos.bar.w},${pos.bar.b}|${pos.off.w},${pos.off.b}`;
}

/** Pips left: how far `side` still has to move everything. */
export function pips(pos: Position, side: Side): number {
    let total = pos.bar[side] * 25;
    for (let p = 1; p <= 24; p++) total += count(pos, p, side) * distance(p, side);
    return total;
}

/** The winner once one side has borne everything off. */
export function winner(pos: Position): Side | null {
    return pos.off.w === (pos.checkers ?? CHECKERS) ? 'w' : pos.off.b === (pos.checkers ?? CHECKERS) ? 'b' : null;
}

/** How a game was won: 1 normally, 2 „марс“ (the loser bore nothing off), 3 when also still on the bar or in the winner's home. */
export function winKind(pos: Position, win: Side): 1 | 2 | 3 {
    const lose = other(win);
    if (pos.off[lose] > 0) return 1;
    const inWinnersHome = Array.from({ length: 6 }, (_, i) => (win === 'w' ? i + 1 : 24 - i)).some((p) => count(pos, p, lose));
    return pos.bar[lose] || inWinnersHome ? 3 : 2;
}
