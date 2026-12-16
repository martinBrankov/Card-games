import { blocker, EMPTY, generate } from './rules';

export interface CubeState {
    level: number;
    size: number;
    cells: number[];
    remaining: number;
    effect: { kind: 'new' } | { kind: 'blocked'; id: number; obstacle: number }
        | { kind: 'fly'; id: number; direction: number } | { kind: 'hint'; id: number };
}

export type CubeEvent = { type: 'tap'; id: number } | { type: 'hint'; face: number } | { type: 'restart' } | { type: 'next' };

export function start(level: number): CubeState {
    const size = level <= 3 ? 3 : level <= 7 ? 4 : 5;
    const cells = generate(size, level);
    return { level, size, cells, remaining: cells.length, effect: { kind: 'new' } };
}

export function change(state: CubeState, event: CubeEvent): CubeState {
    const { level, cells, size, remaining } = state;
    if (event.type === 'restart') return start(level);
    if (event.type === 'next') return remaining ? state : start(level + 1);
    if (!remaining) return state;
    if (event.type === 'hint') {
        for (let i = 0; i < cells.length; i++) {
            const id = (event.face * size * size + i) % cells.length;
            if (cells[id] >= 0 && blocker(cells, size, id) === EMPTY) return { ...state, effect: { kind: 'hint', id } };
        }
        return state;
    }
    const { id } = event;
    if (!Number.isInteger(id) || id < 0 || id >= cells.length || cells[id] === EMPTY) return state;
    const obstacle = blocker(cells, size, id);
    if (obstacle !== EMPTY) return { ...state, effect: { kind: 'blocked', id, obstacle } };
    const next = cells.slice();
    next[id] = EMPTY;
    return { ...state, cells: next, remaining: remaining - 1, effect: { kind: 'fly', id, direction: cells[id] } };
}
