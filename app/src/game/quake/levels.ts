/** The six towers of „Земетресение“ (pure data): the ground, the foundation anchors, the height to reach, the quake and the wind. */
import type { BuildLevel } from '../build-kit/BuildGame';
import type { Vec } from '../physics/vec';

export interface QuakeLevel extends BuildLevel {
    /** The tower must hold the tank's seat on this line (y), and the tank must still be there after the test. */
    mark: number;
    /** The weight put on the top platform (a water tank). */
    weight: number;
    /** The ground's sway at its strongest, px, and how often it sways, Hz. */
    sway: number;
    hz: number;
    /** The wind's push, px/s² on every joint. */
    wind: number;
}

/** The ground's surface. */
export const GROUND = 400;
const BOTTOM = 470;
const ground: Vec[] = [
    { x: -30, y: GROUND },
    { x: 390, y: GROUND },
    { x: 390, y: BOTTOM },
    { x: -30, y: BOTTOM },
];
const at = (...xs: number[]): Vec[] => xs.map((x) => ({ x, y: GROUND }));

function level(name: string, budget: number, mark: number, anchors: Vec[], o: { weight?: number; sway?: number; hz?: number; wind?: number } = {}): QuakeLevel {
    return { name, budget, mark, anchors, rock: [ground], water: null, weight: o.weight ?? 3, sway: o.sway ?? 7, hz: o.hz ?? 1, wind: o.wind ?? 150 };
}

export const LEVELS: QuakeLevel[] = [
    level('Къща', 750, 300, at(140, 220), { sway: 6 }),
    level('Кула', 1350, 240, at(140, 220), { sway: 7 }),
    level('Тесен фундамент', 850, 240, at(160, 200), { sway: 7 }),
    level('Висока кула', 2500, 160, at(120, 180, 240), { sway: 7, wind: 180 }),
    level('Въжета', 1600, 160, at(60, 160, 200, 300), { sway: 8, wind: 180 }),
    level('Небостъргач', 7000, 100, at(60, 140, 220, 300), { weight: 5, sway: 8, wind: 200 }),
];
