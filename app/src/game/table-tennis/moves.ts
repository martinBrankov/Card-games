/**
 * „Тенис на маса“ as pure steps: the player's paddle follows the finger in his half, the serve, and `advance` – the
 * frame cut into short steps: the opponent's paddle goes for the ball, the ball flies and falls, bounces on the
 * table, is hit by the paddle that reaches it after its bounce, and a point is won when the ball lands out, lands
 * on the hitter's own side or bounces twice.
 */
import {
    BALL_R, BOUNCE, FIELD, GRAVITY, LEVELS, NET_Y, PADDLE_R, REACH, REACH_HEIGHT, TABLE, ZONES, flight, nextRandom, onTable, other, playerFlight, playerTarget, serverAfter, sideOf, winnerOf, type Ball, type Side,
} from './rules';
import type { Paddle, PointReason, TableTennisContext, TableTennisEmitted } from './types';

export interface Step {
    context: TableTennisContext;
    events: TableTennisEmitted[];
}

export interface TableTennisInput {
    level?: string;
    seed?: number;
    first?: Side;
}

const STEP_S = 1 / 240;
/** The player's paddle follows the finger at most this fast, px/s. */
const PLAYER_SPEED = 1800;
/** Seconds between a point and the next serve. */
const PAUSE_S = 0.9;
const CENTRE_X = (TABLE.left + TABLE.right) / 2;
const HOME: Record<Side, { x: number; y: number }> = { player: { x: CENTRE_X, y: TABLE.bottom + 18 }, bot: { x: CENTRE_X, y: TABLE.top - 18 } };

const same = (context: TableTennisContext): Step => ({ context, events: [] });

const paddleAt = (side: Side): Paddle => ({ ...HOME[side], vx: 0, vy: 0 });

/** The ball waiting at a server's paddle. */
function restingBall(side: Side, paddle: Paddle): Ball {
    return { x: paddle.x, y: paddle.y + (side === 'player' ? -PADDLE_R - 4 : PADDLE_R + 4), z: 24, vx: 0, vy: 0, vz: 0 };
}

export function createContext(input: TableTennisInput = {}): TableTennisContext {
    const level = input.level ?? 'easy';
    const first = input.first ?? 'player';
    const player = paddleAt('player');
    const bot = paddleAt('bot');
    return {
        level, ball: restingBall(first, first === 'player' ? player : bot), waiting: true, server: first, first, hitBy: null, bounces: 0, rally: 0,
        player, target: { x: player.x, y: player.y }, bot, pause: first === 'bot' ? PAUSE_S : 0, score: [0, 0],
        seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), winner: null,
    };
}

export function newGame(_ctx: TableTennisContext, level: string, seed?: number): Step {
    return { context: createContext({ level, seed }), events: [{ type: 'started', level }] };
}

/** Where the finger wants the paddle (kept in the player's half). */
export function aimAt(ctx: TableTennisContext, x: number, y: number): Step {
    if (ctx.winner) return same(ctx);
    return same({ ...ctx, target: { x: Math.max(PADDLE_R, Math.min(FIELD.width - PADDLE_R, x)), y: Math.max(ZONES.player.top, Math.min(ZONES.player.bottom, y)) } });
}

/** A hit by `side` from where the ball is: the flight to its landing place. */
function hit(ctx: TableTennisContext, side: Side): TableTennisContext {
    let seed = ctx.seed;
    let land: { x: number; y: number };
    let time: number;
    if (side === 'player') {
        land = playerTarget(ctx.ball, ctx.player);
        time = playerFlight(ctx.rally);
    } else if (ctx.rival) {
        // another person: their own stroke, seen from this side
        land = facing(playerTarget(facing(ctx.ball), { ...facing(ctx.bot), vx: -ctx.bot.vx, vy: -ctx.bot.vy }));
        time = playerFlight(ctx.rally);
    } else {
        const lv = LEVELS[ctx.level] ?? LEVELS.easy;
        const a = nextRandom(seed);
        const b = nextRandom(a.seed);
        const c = nextRandom(b.seed);
        seed = c.seed;
        // he aims at a corner or the middle of the player's half, missing by up to his error
        const aimX = CENTRE_X + (a.value - 0.5) * (TABLE.right - TABLE.left) * 0.75;
        // the longer the rally, the shakier his aim (so rallies end)
        const error = lv.botError * (1 + ctx.rally * 0.04);
        land = { x: aimX + (b.value - 0.5) * 2 * error, y: NET_Y + 70 + c.value * 130 };
        time = Math.max(0.5, lv.botFlight - ctx.rally * 0.015);
    }
    return { ...ctx, seed, ball: flight(ctx.ball, land.x, land.y, time), hitBy: side, bounces: 0, rally: ctx.rally + 1, waiting: false };
}

/** The player's serve (only when it is his and the ball waits). */
export function serve(ctx: TableTennisContext): Step {
    if (ctx.winner || !ctx.waiting || ctx.server !== 'player') return same(ctx);
    return { context: hit(ctx, 'player'), events: [{ type: 'hit', by: 'player' }] };
}

/** The other person serves (at a table of the server). */
export function rivalServes(ctx: TableTennisContext): Step {
    if (ctx.winner || !ctx.rival || !ctx.waiting || ctx.server !== 'bot') return same(ctx);
    return { context: hit(ctx, 'bot'), events: [{ type: 'hit', by: 'bot' }] };
}

/** The same rally from the other end of the table. */
export function turned(ctx: TableTennisContext): TableTennisContext {
    const side = <T extends Side | null>(s: T): T => (s === null ? s : other(s as Side)) as T;
    const paddle = (p: Paddle): Paddle => ({ ...facing(p), vx: -p.vx, vy: -p.vy });
    return {
        ...ctx,
        ball: { ...facing(ctx.ball), vx: -ctx.ball.vx, vy: -ctx.ball.vy },
        server: side(ctx.server),
        first: side(ctx.first),
        hitBy: side(ctx.hitBy),
        winner: side(ctx.winner),
        player: paddle(ctx.bot),
        bot: paddle(ctx.player),
        target: facing(ctx.rival ?? ctx.bot),
        rival: ctx.rival && facing(ctx.target),
        score: [ctx.score[1], ctx.score[0]],
    };
}

/** A point to `to`: the score, the next server, the ball back to him. */
function point(ctx: TableTennisContext, to: Side, reason: PointReason, events: TableTennisEmitted[]): TableTennisContext {
    const score: [number, number] = to === 'player' ? [ctx.score[0] + 1, ctx.score[1]] : [ctx.score[0], ctx.score[1] + 1];
    events.push({ type: 'point', to, reason, score });
    const winner = winnerOf(score);
    const server = serverAfter(score[0] + score[1], ctx.first, score);
    const player = { ...ctx.player, vx: 0, vy: 0 };
    const bot = ctx.rival ? { ...ctx.bot, vx: 0, vy: 0 } : paddleAt('bot');
    const next: TableTennisContext = { ...ctx, score, winner, server, hitBy: null, bounces: 0, rally: 0, waiting: true, pause: server === 'bot' ? PAUSE_S : 0, player, bot, ball: restingBall(server, server === 'player' ? player : bot) };
    if (winner) events.push({ type: 'over', winner, score });
    return next;
}

/** A bat follows its finger. */
function moved(from: Paddle, to: { x: number; y: number }, dt: number): Paddle {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = Math.hypot(dx, dy);
    const step = Math.min(d, PLAYER_SPEED * dt);
    const x = d > 0 ? from.x + (dx / d) * step : from.x;
    const y = d > 0 ? from.y + (dy / d) * step : from.y;
    return { x, y, vx: (x - from.x) / dt, vy: (y - from.y) / dt };
}

/** A place on the table as the other side sees it. */
export const facing = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: FIELD.width - p.x, y: FIELD.height - p.y });

/** The opponent's paddle: goes where the ball will be when it comes to his end (or home), at his speed. */
function moveBot(ctx: TableTennisContext, dt: number): Paddle {
    if (ctx.rival) return moved(ctx.bot, ctx.rival, dt);
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const b = ctx.ball;
    let goal = HOME.bot;
    if (!ctx.waiting && ctx.hitBy === 'player') {
        // where the ball crosses his hitting line (after it bounced on his side)
        const lineY = TABLE.top - 10;
        const t = b.vy < 0 ? Math.max(0, (b.y - lineY) / -b.vy) : 0;
        goal = { x: Math.max(PADDLE_R, Math.min(FIELD.width - PADDLE_R, b.x + b.vx * t)), y: Math.max(ZONES.bot.top, Math.min(ZONES.bot.bottom, lineY)) };
    } else if (ctx.waiting && ctx.server === 'bot') goal = HOME.bot;
    const dx = goal.x - ctx.bot.x;
    const dy = goal.y - ctx.bot.y;
    const d = Math.hypot(dx, dy);
    const step = Math.min(d, lv.botSpeed * dt);
    const x = d > 0 ? ctx.bot.x + (dx / d) * step : ctx.bot.x;
    const y = d > 0 ? ctx.bot.y + (dy / d) * step : ctx.bot.y;
    return { x, y, vx: dt > 0 ? (x - ctx.bot.x) / dt : 0, vy: dt > 0 ? (y - ctx.bot.y) / dt : 0 };
}

/** The frame's time: paddles, the opponent's serve, then the ball in short steps. */
export function advance(ctx: TableTennisContext, dt: number): Step {
    if (ctx.winner || dt <= 0) return same(ctx);
    const events: TableTennisEmitted[] = [];
    let c: TableTennisContext = { ...ctx };
    // the player's paddle follows the finger
    c.player = moved(c.player, c.target, dt);
    c.bot = moveBot(c, dt);
    if (c.waiting) {
        if (c.server === 'player') c.ball = restingBall('player', c.player);
        else {
            c.ball = restingBall('bot', c.bot);
            if (c.rival) return { context: c, events };
            c.pause = Math.max(0, c.pause - dt);
            if (c.pause === 0) {
                c = hit(c, 'bot');
                events.push({ type: 'hit', by: 'bot' });
            }
        }
        return { context: c, events };
    }
    let left = dt;
    while (left > 0) {
        const h = Math.min(STEP_S, left);
        left -= h;
        const b = { ...c.ball };
        b.x += b.vx * h;
        b.y += b.vy * h;
        b.vz -= GRAVITY * h;
        b.z += b.vz * h;
        c.ball = b;
        // a paddle reaches the ball after it bounced on that side
        const receiver = c.hitBy ? other(c.hitBy) : null;
        if (receiver && c.bounces === 1 && b.z < REACH_HEIGHT) {
            const pad = receiver === 'player' ? c.player : c.bot;
            if (Math.hypot(pad.x - b.x, pad.y - b.y) <= REACH) {
                c = hit(c, receiver);
                events.push({ type: 'hit', by: receiver });
                continue;
            }
        }
        // the ball comes down
        if (b.z <= 0) {
            const hitter = c.hitBy as Side;
            if (onTable(b.x, b.y)) {
                const side = sideOf(b.y);
                if (c.bounces === 0 && side !== hitter) {
                    c.ball = { ...b, z: 0, vz: Math.abs(b.vz) * BOUNCE };
                    c.bounces = 1;
                    events.push({ type: 'bounce' });
                    continue;
                }
                if (c.bounces === 0) return { context: point(c, other(hitter), 'own', events), events };
                return { context: point(c, hitter, 'missed', events), events };
            }
            // on the floor: out if it never bounced, else the receiver missed it
            return { context: point(c, c.bounces === 0 ? other(hitter) : hitter, c.bounces === 0 ? 'out' : 'missed', events), events };
        }
        // far off the field: as on the floor
        if (b.y < -60 || b.y > FIELD.height + 60 || b.x < -60 || b.x > FIELD.width + 60) {
            const hitter = c.hitBy as Side;
            return { context: point(c, c.bounces === 0 ? other(hitter) : hitter, c.bounces === 0 ? 'out' : 'missed', events), events };
        }
    }
    return { context: c, events };
}

export { BALL_R };
