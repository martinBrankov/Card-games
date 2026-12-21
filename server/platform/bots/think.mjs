// How long a persona (personas.mjs) thinks before it moves, the way a person does (Martin: „понякога играят веднага,
// понякога се замислят, но не повече от 15–20 секунди; мисленето да е в по-сложните ситуации“): a forced move, an
// opening move or an obvious recapture goes at once; a position with many captures, a check or several moves of about
// the same worth takes longer; now and then a move comes at once anyway; the clock is watched (little time left →
// quick moves). Never longer than the persona's own limit, which is 15–20 seconds.
import { clamp, normal } from './personas.mjs';

const SHORTEST = 300;

/** A random duration from `low` to `high` ms. */
const span = (random, low, high) => low + random() * (high - low);

/**
 * How hard a chess position looks (0 easy … 1 hard), from what the search saw: `legal` moves, `captures` among them,
 * `check`, `close` = moves within 40 centipawns of the best one, `spread` = how much better the best one is than the
 * second, `fullmove`.
 */
export function chessComplexity({ legal, captures = 0, check = false, close = 1, spread = 0, fullmove = 1 }) {
    const width = clamp((legal - 8) / 32, 0, 1);
    const tension = clamp(captures / 5, 0, 1);
    const choice = close >= 3 && spread < 40 ? 1 : spread < 60 ? 0.6 : spread > 300 ? 0 : 0.25;
    const middle = fullmove >= 10 && fullmove <= 35 ? 1 : 0.4;
    return clamp(0.2 * width + 0.25 * tension + 0.15 * (check ? 1 : 0) + 0.25 * choice + 0.15 * middle, 0, 1);
}

/**
 * The persona's thinking time for a chess move, in ms. `m`: the position's measures (`chessComplexity`) plus `clock`
 * (ms left on its clock) and `recapture` (the best move takes back on the square just taken on).
 */
export function chessThink(m, persona, random = Math.random) {
    const limit = Math.min(persona.maxThink ?? 18000, 20000);
    if (m.legal <= 1) return span(random, 400, 1300);
    const hard = chessComplexity(m);
    let time;
    if (m.fullmove <= 4 && !m.check) time = span(random, 500, 2600); // the opening goes from memory
    else if (m.recapture && m.spread > 150) time = span(random, 700, 2400); // taking back
    else if (hard < 0.55 && random() < (persona.instant ?? 0.1)) time = span(random, 400, 1400); // at once
    else time = (persona.pace ?? 1) * (1100 + hard * hard * 16000) * Math.exp(normal(random, 0, 0.35));
    // The clock: a share of what is left for the rest of the game (more for a hard move), quick when it runs low.
    const clock = m.clock ?? 300000;
    if (clock < 25000) time = Math.min(time, span(random, 300, 1500));
    else time = Math.min(time, (clock / Math.max(12, 40 - (m.fullmove ?? 1) / 2)) * (hard > 0.6 ? 3 : 1.6));
    return Math.round(clamp(time, SHORTEST, limit));
}

/**
 * The persona's thinking time in Belot, in ms: `options` = cards it may play (or calls it may make), `bidding`,
 * `leads` (it starts the trick). One possible card goes at once; bidding and leading take longer.
 */
export function belotThink({ options, bidding = false, leads = false }, persona, random = Math.random) {
    const limit = Math.min(persona.maxThink ?? 15000, 12000);
    if (options <= 1) return Math.round(span(random, 500, 1400));
    if (random() < (persona.instant ?? 0.1)) return Math.round(span(random, 500, 1500));
    const base = bidding ? 1200 + Math.min(options, 6) * 450 : 700 + Math.min(options, 8) * 420 + (leads ? 1100 : 0);
    return Math.round(clamp((persona.pace ?? 1) * base * Math.exp(normal(random, 0, 0.4)), SHORTEST, limit));
}

/**
 * The move a persona of `skill` (0–1) plays among `ranked` (best first, `{ score }` in centipawns): the best one by
 * its own judgement – the scores blurred more the weaker it is – and now and then a slip to one of the next few.
 * A mate (a score past ±90 000) is never blurred away.
 */
export function chooseLikePerson(ranked, skill, random = Math.random) {
    if (ranked.length <= 1) return ranked[0];
    const weak = 1 - clamp(skill, 0, 1);
    if (random() < 0.015 + weak * 0.08) {
        const few = ranked.filter((m) => m.score > -90000).slice(0, 2 + Math.round(weak * 5));
        if (few.length) return few[Math.floor(random() * few.length)];
    }
    const blur = 12 + weak * weak * 240;
    let best = ranked[0];
    let bestSeen = -Infinity;
    for (const m of ranked) {
        const seen = m.score + normal(random, 0, blur);
        if (seen > bestSeen) [best, bestSeen] = [m, seen];
    }
    return best;
}

/** A pause of a person at the table (reading a result, answering an offer), ms. */
export const pause = (random, low, high) => Math.round(span(random, low, high));
