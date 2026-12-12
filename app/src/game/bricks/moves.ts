/**
 * „Тухлички“ as pure steps: the paddle follows the finger, a launch, and `advance` – the frame's time cut into
 * short steps: the ball flies, bounces off walls, the paddle and bricks (which crack, break and sometimes drop a
 * capsule), capsules fall and are caught, a ball below the paddle costs a life; the stage is cleared when only
 * steel is left.
 */
import { BALL_R, CAPSULE, FIELD, LEVELS, MAX_BOUNCE, PADDLE, POWER_S, STAGE_BONUS, BRICK, aim, brickPoints, bricksLeft, nextRandom, overlap, stageBricks, steady, type Ball, type CapsuleKind } from './rules';
import type { BricksContext, BricksEmitted } from './types';

export interface Step {
    context: BricksContext;
    events: BricksEmitted[];
}

export interface BricksInput {
    level?: string;
    stage?: number;
    seed?: number;
}

/** The longest step of the ball, s (short enough never to pass through a brick). */
const STEP_S = 1 / 240;
/** The paddle's top speed following the finger, px/s. */
const PADDLE_SPEED = 2400;
/** Each brick hit makes the ball this much faster (up to the level's top speed). */
const SPEED_UP = 1.006;
const SLOW = 0.7;

const same = (context: BricksContext): Step => ({ context, events: [] });

export const paddleWidth = (ctx: Pick<BricksContext, 'wide'>): number => (ctx.wide > 0 ? PADDLE.wide : PADDLE.width);

const restingBall = (paddle: number): Ball => ({ x: paddle, y: PADDLE.y - BALL_R - 0.5, vx: 0, vy: 0, stuck: true });

/** The speed of a stage: each round of all stages starts faster. */
const stageSpeed = (level: string, stage: number): number => {
    const lv = LEVELS[level] ?? LEVELS.easy;
    return Math.min(lv.max, lv.speed * (1 + 0.12 * Math.floor(stage / 8)));
};

export function createContext(input: BricksInput = {}): BricksContext {
    const level = input.level ?? 'easy';
    const lv = LEVELS[level] ?? LEVELS.easy;
    const stage = input.stage ?? 0;
    const paddle = FIELD.width / 2;
    return {
        level, stage, bricks: stageBricks(stage, lv.steel), ball: restingBall(paddle), paddle, target: paddle, capsules: [], drops: 0, wide: 0, slow: 0,
        speed: stageSpeed(level, stage), lives: lv.lives, score: 0, seed: Math.max(1, Math.floor(input.seed ?? Math.random() * 2147483646)), cleared: false, over: false,
    };
}

export function newGame(_ctx: BricksContext, level: string, seed?: number): Step {
    const context = createContext({ level, seed });
    return { context, events: [{ type: 'started', level, stage: 0 }] };
}

/** The next stage, after a cleared one (the score and lives stay). */
export function nextStage(ctx: BricksContext): Step {
    if (!ctx.cleared) return same(ctx);
    const stage = ctx.stage + 1;
    const lv = LEVELS[ctx.level] ?? LEVELS.easy;
    const paddle = FIELD.width / 2;
    const context: BricksContext = { ...ctx, stage, bricks: stageBricks(stage, lv.steel), ball: restingBall(paddle), paddle, target: paddle, capsules: [], wide: 0, slow: 0, speed: stageSpeed(ctx.level, stage), cleared: false };
    return { context, events: [{ type: 'started', level: ctx.level, stage }] };
}

/** Where the finger wants the paddle (its middle, kept inside the field). */
export function aimAt(ctx: BricksContext, x: number): Step {
    if (ctx.over || ctx.cleared) return same(ctx);
    const half = paddleWidth(ctx) / 2;
    return same({ ...ctx, target: Math.max(half, Math.min(FIELD.width - half, x)) });
}

/** Sends a resting ball off, a little to the side the paddle last moved from the middle. */
export function launch(ctx: BricksContext): Step {
    if (ctx.over || ctx.cleared || !ctx.ball.stuck) return same(ctx);
    const side = ctx.paddle < FIELD.width / 2 ? 1 : -1;
    const v = aim((side * 18 * Math.PI) / 180, ctx.speed);
    return { context: { ...ctx, ball: { ...ctx.ball, ...v, stuck: false } }, events: [{ type: 'launched' }] };
}

function pickCapsule(seed: number): { kind: CapsuleKind | null; seed: number } {
    const a = nextRandom(seed);
    if (a.value >= CAPSULE.chance) return { kind: null, seed: a.seed };
    const b = nextRandom(a.seed);
    return { kind: b.value < 0.45 ? 'wide' : b.value < 0.85 ? 'slow' : 'life', seed: b.seed };
}

/** The frame's time: the paddle moves, then the ball and the capsules in short steps. */
export function advance(ctx: BricksContext, dt: number): Step {
    if (ctx.over || ctx.cleared || dt <= 0) return same(ctx);
    const events: BricksEmitted[] = [];
    let c: BricksContext = { ...ctx, wide: Math.max(0, ctx.wide - dt), slow: Math.max(0, ctx.slow - dt) };
    // the paddle
    const half = paddleWidth(c) / 2;
    const target = Math.max(half, Math.min(FIELD.width - half, c.target));
    const move = Math.max(-PADDLE_SPEED * dt, Math.min(PADDLE_SPEED * dt, target - c.paddle));
    c.paddle = Math.max(half, Math.min(FIELD.width - half, c.paddle + move));
    if (c.ball.stuck) c.ball = restingBall(c.paddle);
    // the capsules
    if (c.capsules.length) {
        const kept = [];
        for (const cap of c.capsules) {
            const y = cap.y + CAPSULE.speed * dt;
            const caught = y + CAPSULE.height / 2 >= PADDLE.y && y - CAPSULE.height / 2 <= PADDLE.y + PADDLE.height && Math.abs(cap.x - c.paddle) <= half + CAPSULE.width / 2;
            if (caught) {
                events.push({ type: 'caught', kind: cap.kind });
                if (cap.kind === 'wide') c.wide = POWER_S;
                if (cap.kind === 'slow') c.slow = POWER_S;
                if (cap.kind === 'life') c.lives += 1;
            } else if (y < FIELD.height + 20) kept.push({ ...cap, y });
        }
        c.capsules = kept;
    }
    if (c.ball.stuck) return { context: c, events };
    // the ball, in short steps
    let left = dt;
    let bricks = c.bricks;
    let ball = { ...c.ball };
    while (left > 0) {
        const h = Math.min(STEP_S, left);
        left -= h;
        const speedNow = c.speed * (c.slow > 0 ? SLOW : 1);
        const v = steady(ball.vx, ball.vy, speedNow);
        ball.vx = v.vx;
        ball.vy = v.vy;
        const prevBottom = ball.y + BALL_R;
        ball.x += ball.vx * h;
        ball.y += ball.vy * h;
        if (ball.x < BALL_R) {
            ball.x = BALL_R;
            ball.vx = Math.abs(ball.vx);
            events.push({ type: 'bounced', on: 'wall' });
        } else if (ball.x > FIELD.width - BALL_R) {
            ball.x = FIELD.width - BALL_R;
            ball.vx = -Math.abs(ball.vx);
            events.push({ type: 'bounced', on: 'wall' });
        }
        if (ball.y < BALL_R) {
            ball.y = BALL_R;
            ball.vy = Math.abs(ball.vy);
            events.push({ type: 'bounced', on: 'wall' });
        }
        // the paddle: the ball comes down onto its top; where it meets sets the way out
        if (ball.vy > 0 && prevBottom <= PADDLE.y + 1 && ball.y + BALL_R >= PADDLE.y && Math.abs(ball.x - c.paddle) <= paddleWidth(c) / 2 + BALL_R * 0.6) {
            const off = Math.max(-1, Math.min(1, (ball.x - c.paddle) / (paddleWidth(c) / 2)));
            const out = aim(off * MAX_BOUNCE, speedNow);
            ball = { ...ball, ...out, y: PADDLE.y - BALL_R };
            events.push({ type: 'bounced', on: 'paddle' });
        }
        // a brick (one a step)
        for (let i = 0; i < bricks.length; i++) {
            const b = bricks[i];
            if (b.hits === 0) continue;
            const o = overlap(ball.x, ball.y, BALL_R, b.x, b.y, BRICK.width, BRICK.height);
            if (!o) continue;
            ball.x += o.nx * o.depth;
            ball.y += o.ny * o.depth;
            if (o.nx) ball.vx = Math.abs(ball.vx) * o.nx;
            if (o.ny) ball.vy = Math.abs(ball.vy) * o.ny;
            if (b.hits < 0) {
                events.push({ type: 'bounced', on: 'steel' });
                break;
            }
            const hits = b.hits - 1;
            bricks = bricks.map((x, k) => (k === i ? { ...x, hits } : x));
            c.speed = Math.min((LEVELS[c.level] ?? LEVELS.easy).max, c.speed * SPEED_UP);
            events.push({ type: 'hit', index: i, broken: hits === 0, x: b.x + BRICK.width / 2, y: b.y + BRICK.height / 2 });
            if (hits === 0) {
                c.score += brickPoints(b.of);
                const cap = pickCapsule(c.seed);
                c.seed = cap.seed;
                if (cap.kind) {
                    c.drops += 1;
                    c.capsules = [...c.capsules, { id: c.drops, x: b.x + BRICK.width / 2, y: b.y + BRICK.height / 2, kind: cap.kind }];
                    events.push({ type: 'dropped', kind: cap.kind });
                }
            }
            break;
        }
        // below the paddle: a life gone
        if (ball.y - BALL_R > FIELD.height) {
            c.lives -= 1;
            events.push({ type: 'lost', lives: c.lives });
            c = { ...c, bricks, capsules: [], wide: 0, slow: 0 };
            if (c.lives <= 0) {
                events.push({ type: 'over', score: c.score, stage: c.stage });
                return { context: { ...c, ball: restingBall(c.paddle), over: true }, events };
            }
            return { context: { ...c, ball: restingBall(c.paddle) }, events };
        }
        if (!bricksLeft(bricks)) {
            const bonus = STAGE_BONUS * (c.stage + 1);
            events.push({ type: 'cleared', stage: c.stage, bonus });
            return { context: { ...c, bricks, score: c.score + bonus, ball: restingBall(c.paddle), capsules: [], cleared: true }, events };
        }
    }
    return { context: { ...c, bricks, ball }, events };
}
