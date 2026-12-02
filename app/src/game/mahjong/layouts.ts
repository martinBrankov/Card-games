import { spotsOf, type LayerPlan, type Spot } from './rules';

/** A layout of the table: a name for people and the layers. */
export interface Layout {
    id: string;
    name: string;
    layers: LayerPlan[];
}

/**
 * „Пирамида“: 118 tiles in five layers, 8 tiles wide so they are big enough on a phone.
 * Layer 0 is 8 × 8 without the corners, then 6 × 6, 4 × 4, 2 × 2 and two tiles on top, half a tile down.
 */
export const PYRAMID: Layout = {
    id: 'pyramid',
    name: 'Пирамида',
    layers: [
        { rows: ['.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.'] },
        { rows: ['XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX', 'XXXXXX'], dx: 2, dy: 2 },
        { rows: ['XXXX', 'XXXX', 'XXXX', 'XXXX'], dx: 4, dy: 4 },
        { rows: ['XX', 'XX'], dx: 6, dy: 6 },
        { rows: ['XX'], dx: 6, dy: 7 },
    ],
};

export const LAYOUTS: Layout[] = [PYRAMID];

export function layoutSpots(id: string): Spot[] {
    return spotsOf((LAYOUTS.find((l) => l.id === id) ?? PYRAMID).layers);
}

/** Width / height of a layout in half tiles and its number of layers. */
export function layoutExtent(spots: readonly Spot[]): { columns: number; rows: number; layers: number } {
    return {
        columns: Math.max(...spots.map((s) => s.x)) + 2,
        rows: Math.max(...spots.map((s) => s.y)) + 2,
        layers: Math.max(...spots.map((s) => s.z)) + 1,
    };
}
