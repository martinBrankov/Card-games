import { blocker, EMPTY, generate, routeFor } from './rules';

export interface CubeState {
    level: number;
    size: number;
    cells: number[];
    paths: number[][];
    remaining: number;
    effect: { kind: 'new' } | { kind: 'blocked'; id: number; obstacle: number }
        | { kind: 'fly'; id: number; track: number[] } | { kind: 'hint'; id: number };
}

export type CubeEvent = { type: 'tap'; id: number } | { type: 'hint'; face: number } | { type: 'restart' } | { type: 'next' };

export function start(level: number): CubeState {
    const size = level <= 3 ? 8 : level <= 7 ? 10 : 12;
    const { cells, paths } = generate(size, level);
    return { level, size, cells, paths, remaining: paths.length, effect: { kind: 'new' } };
}

export function change(state: CubeState, event: CubeEvent): CubeState {
    const { level, cells, paths, size, remaining } = state;
    if (event.type === 'restart') return start(level);
    if (event.type === 'next') return remaining ? state : start(level + 1);
    if (!remaining) return state;
    if (event.type === 'hint') {
        for (let i = 0; i < cells.length; i++) {
            const id = (event.face * size * size + i) % cells.length;
            const path = paths[cells[id]];
            if (path && path[0] === id && blocker(cells, size, path) === EMPTY) return { ...state, effect: { kind: 'hint', id } };
        }
        return state;
    }
    const path = paths[cells[event.id]];
    if (!path) return state;
    const id = path[0];
    const obstacle = blocker(cells, size, path);
    if (obstacle !== EMPTY) return { ...state, effect: { kind: 'blocked', id, obstacle } };
    const next = cells.slice();
    for (const square of path) next[square] = EMPTY;
    return { ...state, cells: next, remaining: remaining - 1, effect: { kind: 'fly', id, track: [...path].reverse().concat(routeFor(path, size)) } };
}
