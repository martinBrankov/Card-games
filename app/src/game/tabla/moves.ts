import { choosePlay, takesDouble, wantsToDouble } from './bot';
import { applyStep, diceToPlay, initialPosition, landing, nextSteps, other, playComplete, winKind, winner, type Side, type Step, type To } from './rules';
import type { GameResult, TablaContext, TablaEmitted, TablaRules } from './types';

/**
 * Every change to a tabla match as a pure function (dice come from `random`, which tests fix):
 * context in → next context + announcements out.
 */
export interface Change {
    context: TablaContext;
    events: TablaEmitted[];
}

export interface TablaInput {
    rules?: Partial<TablaRules>;
    random?: () => number;
}

export const DEFAULT_TABLA_RULES: TablaRules = { target: 5, doubling: true, botDelay: 700, stepDelay: 450 };

const die = (random: () => number) => 1 + Math.floor(random() * 6);

export function createContext(input: TablaInput = {}): TablaContext {
    const position = initialPosition(input.rules?.variant);
    return {
        rules: { ...DEFAULT_TABLA_RULES, ...input.rules },
        random: input.random ?? Math.random,
        position,
        turnStart: position,
        turn: 'w',
        dice: null,
        done: [],
        botPlan: [],
        cube: { value: 1, owner: null },
        score: { w: 0, b: 0 },
        games: 0,
        rolls: 0,
        result: null,
    };
}

export function newMatch(ctx: TablaContext): TablaContext {
    return createContext({ rules: ctx.rules, random: ctx.random });
}

/** A new game: checkers back, cube at 1. */
export function newGame(ctx: TablaContext): Change {
    const position = initialPosition(ctx.rules.variant);
    const context = { ...ctx, position, turnStart: position, dice: null, done: [], botPlan: [], cube: { value: 1, owner: null }, rolls: 0, games: ctx.games + 1, result: null };
    return { context, events: [{ type: 'started', position, score: ctx.score }] };
}

/** Each side throws one die; the higher starts and plays both. Equal: throw again. */
export function openingRoll(ctx: TablaContext): Change {
    const dice = { w: die(ctx.random), b: die(ctx.random) };
    const starts: Side | null = dice.w === dice.b ? null : dice.w > dice.b ? 'w' : 'b';
    const context = starts ? { ...ctx, rolls: 1, turn: starts, dice: [dice.w, dice.b] as [number, number], done: [], turnStart: ctx.position } : ctx;
    return { context, events: [{ type: 'opening', dice, starts }] };
}

export function roll(ctx: TablaContext): Change {
    const dice: [number, number] = [die(ctx.random), die(ctx.random)];
    return { context: { ...ctx, rolls: ctx.rolls + 1, dice, done: [], turnStart: ctx.position }, events: [{ type: 'rolled', side: ctx.turn, dice }] };
}

/** Steps the side to move may take now. */
export function movesNow(ctx: TablaContext) {
    return ctx.dice ? nextSteps(ctx.turnStart, ctx.turn, diceToPlay(ctx.dice), ctx.done) : [];
}

/** Where the picked checker goes: with one die or several (the same checker), or a place it cannot go to now. */
export interface Reach {
    to: To;
    /** The dice it takes, in the order they are played. */
    dice: number[];
    /** The steps that get it there (empty when it cannot go). */
    steps: Step[];
    /** False: the die points there, but the checker may not go (2+ enemy checkers, or the roll could not be played). */
    open: boolean;
}

/** The dice of the roll still to play this turn. */
export function diceLeft(ctx: TablaContext): number[] {
    if (!ctx.dice) return [];
    const left = diceToPlay(ctx.dice);
    for (const s of ctx.done) left.splice(left.indexOf(s.die), 1);
    return left;
}

/**
 * Every place the checker on `from` reaches with the dice left: one die each (open, or closed where it may not
 * step: the player sees it but cannot play it), and the same checker on with the other dice, every step legal.
 */
export function reachFrom(ctx: TablaContext, from: number | 'bar'): Reach[] {
    if (!ctx.dice) return [];
    const out: Reach[] = [];
    const add = (r: Reach) => {
        const at = out.findIndex((o) => o.to === r.to);
        if (at === -1) out.push(r);
        else if (r.open && (!out[at].open || r.steps.length < out[at].steps.length)) out[at] = r;
    };
    // Follow only legal prefixes. Show the first blocked landing, unless another order reaches it.
    const walk = (c: TablaContext, at: number | 'bar', steps: Step[]) => {
        const moves = movesNow(c).filter((m) => m.from === at);
        for (const die of new Set(diceLeft(c))) {
            const s = moves.find((m) => m.die === die);
            const dice = [...steps.map((d) => d.die), die];
            if (!s) {
                const to = landing(at, die, c.turn, c.rules.variant);
                if (to !== 'off') add({ to, dice, steps: [], open: false });
                continue;
            }
            const all = [...steps, s];
            add({ to: s.to, dice, steps: all, open: true });
            if (s.to !== 'off') walk(step(c, s.from, s.to).context, s.to, all);
        }
    };
    walk(ctx, from, []);
    return out;
}

export function canStep(ctx: TablaContext, from: number | 'bar', to: number | 'off'): boolean {
    return movesNow(ctx).some((s) => s.from === from && s.to === to);
}

/** One checker of the side to move. */
export function step(ctx: TablaContext, from: number | 'bar', to: number | 'off'): Change {
    const s = movesNow(ctx).find((m) => m.from === from && m.to === to);
    if (!s) return { context: ctx, events: [] };
    const position = applyStep(ctx.position, ctx.turn, s);
    return { context: { ...ctx, position, done: [...ctx.done, s] }, events: [{ type: 'moved', side: ctx.turn, step: s, position }] };
}

export function undo(ctx: TablaContext): Change {
    return { context: { ...ctx, position: ctx.turnStart, done: [] }, events: [{ type: 'undone', position: ctx.turnStart }] };
}

/** The roll is fully played (or nothing more can be moved). */
export function turnComplete(ctx: TablaContext): boolean {
    return ctx.dice !== null && playComplete(ctx.turnStart, ctx.turn, diceToPlay(ctx.dice), ctx.done);
}

export function noMoves(ctx: TablaContext): boolean {
    return ctx.dice !== null && ctx.done.length === 0 && movesNow(ctx).length === 0;
}

export function announceNoMove(ctx: TablaContext): Change {
    return { context: ctx, events: [{ type: 'noMove', side: ctx.turn }] };
}

/** The turn passes (or the game ends). */
export function endTurn(ctx: TablaContext): Change {
    const win = winner(ctx.position);
    if (win) return finishGame(ctx, { winner: win, kind: winKind(ctx.position, win), points: ctx.cube.value * winKind(ctx.position, win), dropped: false });
    // Separate four-step groups keep move search bounded and let the player commit each double.
    if (ctx.rules.variant === 'dilbara' && ctx.rolls > 3 && ctx.done.length === 4 && ctx.dice && ctx.dice[0] < 6) {
        const n = ctx.dice[0] + 1;
        const dice: [number, number] = [n, n];
        return { context: { ...ctx, dice, done: [], botPlan: [], turnStart: ctx.position },
            events: [{ type: 'rolled', side: ctx.turn, dice }] };
    }
    return { context: { ...ctx, turn: other(ctx.turn), dice: null, done: [], botPlan: [], turnStart: ctx.position }, events: [] };
}

export function finishGame(ctx: TablaContext, result: GameResult): Change {
    const score = { ...ctx.score, [result.winner]: ctx.score[result.winner] + result.points };
    const events: TablaEmitted[] = [{ type: 'gameOver', result, score }];
    const champion = (['w', 'b'] as Side[]).find((s) => score[s] >= ctx.rules.target);
    if (champion) events.push({ type: 'matchOver', winner: champion, score });
    return { context: { ...ctx, score, result, dice: null, done: [] }, events };
}

export function matchOver(ctx: TablaContext): boolean {
    return ctx.score.w >= ctx.rules.target || ctx.score.b >= ctx.rules.target;
}

// ---------------------------------------------------------------- doubling

/** The side to move may double before its roll: cube in the middle or its own. */
export function canDouble(ctx: TablaContext): boolean {
    return ctx.rules.doubling && ctx.dice === null && ctx.cube.value < 64 && (ctx.cube.owner === null || ctx.cube.owner === ctx.turn);
}

export function offerDouble(ctx: TablaContext): Change {
    return { context: ctx, events: [{ type: 'doubled', by: ctx.turn, value: ctx.cube.value * 2 }] };
}

/** The double is taken: the cube doubles and goes to the taker. */
export function takeDouble(ctx: TablaContext): Change {
    const taker = other(ctx.turn);
    const value = ctx.cube.value * 2;
    return { context: { ...ctx, cube: { value, owner: taker } }, events: [{ type: 'taken', by: taker, value }] };
}

/** The double is refused: the doubler wins the cube's value. */
export function dropDouble(ctx: TablaContext): Change {
    return finishGame(ctx, { winner: ctx.turn, kind: 1, points: ctx.cube.value, dropped: true });
}

export function botWantsToDouble(ctx: TablaContext): boolean {
    return canDouble(ctx) && wantsToDouble(ctx.position, ctx.turn);
}

export function botTakes(ctx: TablaContext): boolean {
    return takesDouble(ctx.position, other(ctx.turn));
}

// ---------------------------------------------------------------- the bot's checkers

/** The bot decides its whole play; it is then shown one checker at a time. */
export function planBot(ctx: TablaContext): TablaContext {
    return { ...ctx, botPlan: ctx.dice ? choosePlay(ctx.position, ctx.turn, diceToPlay(ctx.dice), ctx.random) : [] };
}

export function botStep(ctx: TablaContext): Change {
    const [next, ...rest] = ctx.botPlan;
    if (!next) return { context: ctx, events: [] };
    const change = step({ ...ctx, botPlan: rest }, next.from, next.to);
    return change.events.length ? change : { context: { ...ctx, botPlan: [] }, events: [] };
}
