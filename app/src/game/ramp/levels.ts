/** The six jumps of „Рампа“ (pure data): the hill the car comes down, the gap, where it lands, the anchors, the budget. */
import type { BuildLevel } from '../build-kit/BuildGame';
import type { Vec } from '../physics/vec';

export interface RampLevel extends BuildLevel {
    /** The car has made it when its rear passes this x on the ground. */
    finish: number;
}

/** Level ground; anchors at road height are 3 px lower (a deck's middle). */
export const ROAD = 257;
export const ROAD_ANCHOR = 260;
/** The car starts on the hill top, its rear here. */
export const START = { x: 2, y: 217 };
const BOTTOM = 470;

/** The hill: a top, a slope down to the road, the road to the edge at `edge`. */
const hill = (edge: number): Vec[] => [
    { x: -30, y: START.y },
    { x: 30, y: START.y },
    { x: 100, y: ROAD },
    { x: edge, y: ROAD },
    { x: edge, y: BOTTOM },
    { x: -30, y: BOTTOM },
];
const block = (x0: number, y0: number, x1: number): Vec[] => [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: BOTTOM },
    { x: x0, y: BOTTOM },
];

/** The rock wall at the field's right edge (a car that jumps too far stops there). */
const WALL: Vec[] = [
    { x: 352, y: -40 },
    { x: 400, y: -40 },
    { x: 400, y: BOTTOM },
    { x: 352, y: BOTTOM },
];

function level(name: string, budget: number, rock: Vec[][], anchors: Vec[], water: number | null = null): RampLevel {
    return { name, budget, rock: [hill(120), ...rock, WALL], anchors: [{ x: 120, y: ROAD_ANCHOR }, { x: 120, y: 320 }, ...anchors], water, finish: 296 };
}

export const LEVELS: RampLevel[] = [
    level('Първи скок', 600, [block(240, ROAD, 390)], []),
    level('Река', 650, [block(280, ROAD, 390)], [], 400),
    level('По-високо', 1250, [block(260, 197, 390)], []),
    level('Стена', 1300, [block(280, ROAD, 390), block(250, 210, 262)], [], 400),
    level('Нисък таван', 650, [block(290, ROAD, 390), [{ x: 170, y: -40 }, { x: 300, y: -40 }, { x: 300, y: 184 }, { x: 170, y: 184 }]], [], 400),
    level('Две пропасти', 750, [block(180, ROAD, 260), block(320, ROAD, 390)], [{ x: 180, y: ROAD_ANCHOR }, { x: 260, y: ROAD_ANCHOR }, { x: 260, y: 320 }], 400),
];
