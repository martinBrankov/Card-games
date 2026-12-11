/** „Думи на дъска“ as pure steps: a word laid, an exchange, a pass, the end; Георги's choice by level. */
import { RACK, SCORELESS_END, emptyBoard, evaluate, findMoves, fullBag, otherSide, rackValue, unknownWords, type Placement, type Side } from './rules';
import type { WordBoardContext, WordBoardEmitted } from './types';

export interface Step {
    context: WordBoardContext;
    events: WordBoardEmitted[];
}

export interface WordBoardInput {
    level?: string;
    botDelay?: number;
    random?: () => number;
}

export function createContext(input: WordBoardInput = {}): WordBoardContext {
    const random = input.random ?? Math.random;
    const bag = fullBag(random);
    const player = bag.splice(0, RACK);
    const bot = bag.splice(0, RACK);
    return {
        level: input.level ?? 'medium',
        board: emptyBoard(),
        racks: { player, bot },
        bag,
        scores: { player: 0, bot: 0 },
        turn: 'player',
        scoreless: 0,
        last: [],
        result: null,
        botDelay: input.botDelay ?? 700,
        random,
    };
}

export function newGame(ctx: WordBoardContext, level: string): Step {
    return { context: createContext({ level, botDelay: ctx.botDelay, random: ctx.random }), events: [{ type: 'started', level }] };
}

/** The end: each loses what is left on the rack; who went out also gets the other's. */
function finish(ctx: WordBoardContext, events: WordBoardEmitted[]): Step {
    const left = { player: rackValue(ctx.racks.player), bot: rackValue(ctx.racks.bot) };
    const scores = { player: ctx.scores.player - left.player, bot: ctx.scores.bot - left.bot };
    if (!ctx.racks.player.length) scores.player += left.bot;
    if (!ctx.racks.bot.length) scores.bot += left.player;
    const result = scores.player > scores.bot ? 'won' : scores.player < scores.bot ? 'lost' : 'draw';
    events.push({ type: 'over', result, scores });
    return { context: { ...ctx, scores, result }, events };
}

/** The letters of a move, taken from a rack (null when the rack hasn't them). */
function takeFrom(rack: readonly string[], placements: readonly Placement[]): string[] | null {
    const left = [...rack];
    for (const p of placements) {
        const i = left.indexOf(p.letter);
        if (i < 0) return null;
        left.splice(i, 1);
    }
    return left;
}

/** `side` lays tiles; unknown words need `force` (the player's say-so). */
export function play(ctx: WordBoardContext, side: Side, placements: Placement[], force = false): Step {
    if (ctx.result || ctx.turn !== side) return { context: ctx, events: [] };
    const left = takeFrom(ctx.racks[side], placements);
    if (!left) return { context: ctx, events: [{ type: 'denied', fault: 'rack', unknown: [] }] };
    const result = evaluate(ctx.board, placements);
    if (!result.ok) return { context: ctx, events: [{ type: 'denied', fault: result.fault, unknown: [] }] };
    const unknown = unknownWords(result.words);
    if (unknown.length && !force) return { context: ctx, events: [{ type: 'denied', fault: 'unknown', unknown }] };
    const board = [...ctx.board];
    for (const p of placements) board[p.cell] = p.letter;
    const bag = [...ctx.bag];
    const rack = [...left, ...bag.splice(0, RACK - left.length)];
    const c: WordBoardContext = {
        ...ctx,
        board,
        bag,
        racks: { ...ctx.racks, [side]: rack },
        scores: { ...ctx.scores, [side]: ctx.scores[side] + result.score },
        turn: otherSide(side),
        scoreless: 0,
        last: placements.map((p) => p.cell),
    };
    const events: WordBoardEmitted[] = [{ type: 'played', side, words: result.words.map((w) => ({ word: w.word, score: w.score })), score: result.score, bingo: placements.length === RACK }];
    return rack.length ? { context: c, events } : finish(c, events);
}

/** The whole rack back into the bag for new letters (only while the bag has enough); the turn passes. */
export function exchange(ctx: WordBoardContext, side: Side): Step {
    if (ctx.result || ctx.turn !== side || ctx.bag.length < RACK) return { context: ctx, events: [] };
    const bag = [...ctx.bag, ...ctx.racks[side]];
    for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    const rack = bag.splice(0, RACK);
    const c = { ...ctx, bag, racks: { ...ctx.racks, [side]: rack }, turn: otherSide(side), scoreless: ctx.scoreless + 1 };
    const events: WordBoardEmitted[] = [{ type: 'exchanged', side }];
    return c.scoreless >= SCORELESS_END ? finish(c, events) : { context: c, events };
}

export function pass(ctx: WordBoardContext, side: Side): Step {
    if (ctx.result || ctx.turn !== side) return { context: ctx, events: [] };
    const c = { ...ctx, turn: otherSide(side), scoreless: ctx.scoreless + 1 };
    const events: WordBoardEmitted[] = [{ type: 'passed', side }];
    return c.scoreless >= SCORELESS_END ? finish(c, events) : { context: c, events };
}

/** Георги: hard – the best move; medium – a good one; easy – a modest one; none – new letters or a pass. */
export function botPlays(ctx: WordBoardContext): Step {
    const moves = findMoves(ctx.board, ctx.racks.bot).sort((a, b) => b.score - a.score);
    if (!moves.length) return ctx.bag.length >= RACK ? exchange(ctx, 'bot') : pass(ctx, 'bot');
    const at = ctx.level === 'hard' ? 0 : ctx.level === 'easy' ? Math.floor(moves.length * (0.4 + ctx.random() * 0.6)) : Math.floor(moves.length * ctx.random() * 0.3);
    const move = moves[Math.min(at, moves.length - 1)];
    return play(ctx, 'bot', move.placements);
}
