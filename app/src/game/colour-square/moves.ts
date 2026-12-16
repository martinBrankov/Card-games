import { book, solutions } from './book';
import { options, perLevel, type Position } from './rules';
import type { SquareContext, SquareEvent } from './types';

export const locked = (index: number, id: number) => !!(book[index].fixed & (1 << id));
export const answer = (index: number, id: number) => options[id][book[index].answer[id]];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((k, i) => k === b[i]);

export function start(index: number): SquareContext {
    const pieces = options.map((_, id) =>
        locked(index, id) ? answer(index, id) : { cells: [], face: index < 2 * perLevel ? answer(index, id).face : (index + id) % 4 },
    );
    return { index, pieces, selected: pieces.findIndex((p) => !p.cells.length), moves: 0, hints: 0, won: false };
}

// Prefer a completion that preserves every move. At a dead end retain as many as possible.
function closest(ctx: SquareContext) {
    let best = book[ctx.index].answer;
    let score = -1;
    for (const row of solutions) {
        let matches = 0;
        for (let i = 0; i < row.length; i++) {
            const cells = ctx.pieces[i].cells;
            if (same(cells, options[i][row[i]].cells)) matches++;
            else if (locked(ctx.index, i)) {
                matches = -1;
                break;
            }
        }
        if (matches > score) {
            best = row;
            score = matches;
        }
    }
    return best.map((value, i) => options[i][value]);
}

export function change(ctx: SquareContext, event: SquareEvent): SquareContext {
    const { index } = ctx;
    if (event.type === 'NEW_GAME') return Number.isInteger(event.index) && book[event.index] ? start(event.index) : ctx;
    if (ctx.won) return ctx;
    if (event.type === 'RESET') return start(index);
    const pieces = ctx.pieces.slice();
    let hints = ctx.hints;
    const target = event.type === 'HINT' ? closest(ctx) : null;
    const id = event.type === 'HINT' ? pieces.findIndex((p, i) => !same(p.cells, target![i].cells)) : event.type === 'FLIP' ? ctx.selected : event.id;
    if (!pieces[id] || locked(index, id)) return ctx;
    const current = pieces[id];
    let next: Position;
    if (event.type === 'HINT') {
        next = target![id];
        hints++;
    } else if (event.type === 'MOVE') {
        const candidate = options[id].find((p) => p.face === current.face && same(event.cells, p.cells));
        if (!candidate && event.cells.length) return ctx;
        next = candidate ?? { cells: [], face: current.face };
    } else {
        next = { cells: [], face: event.type === 'TURN' ? current.face ^ (current.face & 4 ? 7 : 4) : current.face ^ (current.face & 4 ? 2 : 1) };
    }
    for (let i = 0; i < pieces.length; i++) {
        if (i === id || !pieces[i].cells.some((k) => next.cells.includes(k))) continue;
        if (event.type !== 'HINT' || locked(index, i)) return ctx;
        pieces[i] = { cells: [], face: pieces[i].face };
    }
    pieces[id] = next;
    const selected = next.cells.length ? pieces.findIndex((p) => !p.cells.length) : id;
    return { index, pieces, selected, moves: ctx.moves + 1, hints, won: pieces.every((p) => p.cells.length > 0) };
}
