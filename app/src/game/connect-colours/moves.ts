/**
 * „Свържи цветовете“ as pure steps: a finger down on a dot (a new line) or on a line (it is cut there and goes
 * on), entering neighbouring squares (going back over the line shortens it, another colour's line is cut),
 * reaching the twin dot ends the line; a hint lays one colour's line; clear empties the board.
 */
import { adjacent, dotAt, joined, makePuzzle, solved, type Puzzle } from './rules';
import type { ConnectColoursContext, ConnectColoursEmitted } from './types';

export interface Step {
    context: ConnectColoursContext;
    events: ConnectColoursEmitted[];
}

export interface ConnectColoursInput {
    level?: string;
    random?: () => number;
    /** A fixed puzzle (tests). */
    puzzle?: Puzzle;
}

export function createContext(input: ConnectColoursInput = {}): ConnectColoursContext {
    const level = input.level ?? 'easy';
    const p = input.puzzle ?? makePuzzle(level, input.random ?? Math.random);
    return { level, size: p.size, pairs: p.pairs, solution: p.solution, lines: p.pairs.map(() => []), active: -1, moves: 0, hints: 0, won: false };
}

export function newGame(_ctx: ConnectColoursContext, level: string, random: () => number = Math.random): Step {
    const context = createContext({ level, random });
    return { context, events: [{ type: 'started', level, size: context.size }] };
}

const lineOf = (ctx: ConnectColoursContext, cell: number) => ctx.lines.findIndex((l) => l.includes(cell));

/** A finger down: on a dot – its line starts again from it; on a line – the line is kept up to there. */
export function down(ctx: ConnectColoursContext, cell: number): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const dot = dotAt(ctx.pairs, cell);
    const lines = ctx.lines.map((l) => [...l]);
    if (dot >= 0) {
        lines[dot] = [cell];
        return { context: { ...ctx, lines, active: dot }, events: [] };
    }
    const owner = lineOf(ctx, cell);
    if (owner < 0) return { context: ctx, events: [] };
    lines[owner] = lines[owner].slice(0, lines[owner].indexOf(cell) + 1);
    return { context: { ...ctx, lines, active: owner }, events: [] };
}

/** The finger on a neighbouring square: back along the line, or on – cutting another line, ending at the twin. */
export function enter(ctx: ConnectColoursContext, cell: number): Step {
    const c = ctx.active;
    if (ctx.won || c < 0) return { context: ctx, events: [] };
    const line = ctx.lines[c];
    const head = line[line.length - 1];
    if (cell === head) return { context: ctx, events: [] };
    // back over its own line: shorten it
    const back = line.indexOf(cell);
    if (back >= 0) {
        const lines = ctx.lines.map((l) => [...l]);
        lines[c] = line.slice(0, back + 1);
        return { context: { ...ctx, lines }, events: [] };
    }
    if (!adjacent(ctx.size, head, cell) || joined(ctx.pairs, ctx.lines, c)) return { context: ctx, events: [] };
    const dot = dotAt(ctx.pairs, cell);
    if (dot >= 0 && dot !== c) return { context: ctx, events: [] };
    const lines = ctx.lines.map((l) => [...l]);
    const events: ConnectColoursEmitted[] = [];
    const other = lineOf(ctx, cell);
    if (other >= 0 && other !== c) {
        lines[other] = lines[other].slice(0, lines[other].indexOf(cell));
        events.push({ type: 'cut', colour: other });
    }
    lines[c] = [...line, cell];
    const context = { ...ctx, lines };
    if (dot === c) events.push({ type: 'joined', colour: c });
    return { context, events };
}

/** The finger lifted: a stroke counts; a full board of joined lines wins. */
export function up(ctx: ConnectColoursContext): Step {
    if (ctx.active < 0) return { context: ctx, events: [] };
    const context = { ...ctx, active: -1, moves: ctx.moves + 1 };
    if (!solved(ctx.size, ctx.pairs, ctx.lines)) return { context, events: [] };
    return { context: { ...context, won: true }, events: [{ type: 'won', moves: context.moves, hints: ctx.hints }] };
}

/** One colour not joined yet gets its line as the puzzle was made (other lines in its way are cut). */
export function hint(ctx: ConnectColoursContext): Step {
    if (ctx.won) return { context: ctx, events: [] };
    const c = ctx.pairs.findIndex((_, k) => ctx.lines[k].join() !== ctx.solution[k].join());
    if (c < 0) return { context: ctx, events: [] };
    const path = ctx.solution[c];
    const lines = ctx.lines.map((l, k) => {
        if (k === c) return [...path];
        const hit = l.findIndex((cell) => path.includes(cell));
        return hit < 0 ? [...l] : l.slice(0, hit);
    });
    const context = { ...ctx, lines, hints: ctx.hints + 1, active: -1 };
    const events: ConnectColoursEmitted[] = [{ type: 'joined', colour: c }];
    if (solved(ctx.size, ctx.pairs, lines)) {
        events.push({ type: 'won', moves: ctx.moves, hints: context.hints });
        return { context: { ...context, won: true }, events };
    }
    return { context, events };
}

export function clear(ctx: ConnectColoursContext): Step {
    if (ctx.won) return { context: ctx, events: [] };
    return { context: { ...ctx, lines: ctx.pairs.map(() => []), active: -1 }, events: [] };
}
