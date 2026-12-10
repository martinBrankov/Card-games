/** The six crossings of „Мостостроител“ (pure data): rock, water, anchors on the 20 px grid, the budget, the truck's load. */
import type { BuildLevel } from '../build-kit/BuildGame';
import { broken } from '../build-kit/cliffs';
import type { Vec } from '../physics/vec';

export interface BridgeLevel extends BuildLevel {
    /** Where the bridge starts and ends (the rock edges at road height). */
    left: number;
    right: number;
    /** The truck's load × its own mass. */
    load: number;
}

/** The road's surface on the rock; the road anchors are 3 px lower (a deck's middle). */
export const ROAD = 257;
export const ROAD_ANCHOR = 260;
/** The truck's rear starts here; it has crossed when its rear passes `right + FINISH`. */
export const START_X = 4;
export const FINISH = 40;
/** The rock goes down past the field (under the buttons) with broken walls (`cliffs.ts`). */
export const BOTTOM = 900;
/** Lower down the walls lean into the gap by at most this share of its width. */
const LEAN = 0.16;

/** A cliff from x0 to x1 with its top at the road (`level` breaks its wall towards the gap). */
function cliff(x0: number, x1: number): Vec[] {
    return [
        { x: x0, y: ROAD },
        { x: x1, y: ROAD },
        { x: x1, y: BOTTOM },
        { x: x0, y: BOTTOM },
    ];
}

const box = (x0: number, y0: number, x1: number, y1: number): Vec[] => [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
];

function level(name: string, budget: number, left: number, right: number, anchors: Vec[], extraRock: Vec[][] = [], water: number | null = 400, load = 1): BridgeLevel {
    const all = [{ x: left, y: ROAD_ANCHOR }, { x: right, y: ROAD_ANCHOR }, ...anchors];
    const lean = (right - left) * LEAN;
    return {
        name,
        budget,
        left,
        right,
        load,
        water,
        anchors: all,
        rock: [broken(cliff(-30, left), all, { lean, seed: left }), broken(cliff(right, 390), all, { lean, seed: right }), ...extraRock],
    };
}

export const LEVELS: BridgeLevel[] = [
    level('Поток', 900, 120, 240, [{ x: 120, y: 320 }, { x: 240, y: 320 }]),
    level('Река', 1300, 100, 260, [{ x: 100, y: 320 }, { x: 260, y: 320 }]),
    level('Каньон', 1800, 80, 280, [{ x: 80, y: 360 }, { x: 280, y: 360 }], [], null),
    level('Скала', 2000, 60, 300, [{ x: 60, y: 320 }, { x: 300, y: 320 }, { x: 180, y: 340 }], [[{ x: 168, y: 342 }, { x: 192, y: 342 }, { x: 204, y: 470 }, { x: 214, y: BOTTOM }, { x: 146, y: BOTTOM }, { x: 156, y: 470 }]]),
    level('Скални кули', 2500, 60, 300, [{ x: 40, y: 160 }, { x: 320, y: 160 }], [box(-30, -30, 40, 160), box(320, -30, 390, 160)]),
    level('Тежък товар', 4600, 60, 300, [{ x: 60, y: 340 }, { x: 300, y: 340 }], [], 400, 2),
];
