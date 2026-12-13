import { book } from './book';
import { options, type Position } from './rules';
import type { SquareContext, SquareEvent } from './types';

export const locked = (index: number, id: number) => !!(book[index].fixed & (1 << id));
export const answer = (index: number, id: number) => options[id][book[index].answer[id]];
const same = (a: number[], b: number[]) => a.length === b.length && a.every((k, i) => k === b[i]);

export function start(index: number): SquareContext {
    const pieces = options.map((_, id) =>
        locked(index, id) ? answer(index, id) : { cells: [], face: index < 40 ? answer(index, id).face : (index + id) % 4 },
    );
    return { index, pieces, selected: pieces.findIndex((p) => !p.cells.length), moves: 0, hints: 0, won: false };
}

export function change(ctx: SquareContext, event: SquareEvent): SquareContext {
    const { index } = ctx;
    if (event.type === 'NEW_GAME') return Number.isInteger(event.index) && book[event.index] ? start(event.index) : ctx;
    if (ctx.won) return ctx;
    if (event.type === 'RESET') return start(index);
    const pieces = ctx.pieces.slice();
    let hints = ctx.hints;
    const id =
        event.type === 'HINT' ? pieces.findIndex((p, i) => !same(p.cells, answer(index, i).cells)) : event.type === 'FLIP' ? ctx.selected : event.id;
    if (!pieces[id] || locked(index, id)) return ctx;
    const current = pieces[id];
    let next: Position;
    if (event.type === 'HINT') {
        next = answer(index, id);
        hints++;
    } else if (event.type === 'MOVE') {
        const candidate = options[id].find((p) => p.face === current.face && same(event.cells, p.cells));
        if (!candidate && event.cells.length) return ctx;
        next = candidate ?? { cells: [], face: current.face };
    } else {
        next = { cells: [], face: current.face ^ (event.type === 'TURN' ? 3 : 1) };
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
