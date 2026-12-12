/**
 * Rules of „Оцветяване“ (a colouring book for small children): a line picture made of areas and a box of paints.
 * The child picks a paint and taps an area – it fills with that colour. A picture with every area coloured is done
 * („Браво!“, a star) and the next one comes. Levels by age: the small ones get the simplest pictures, the middle
 * ones all of them, the big ones colour „по образец“ – like a small sample in the corner, and only the sample's
 * colours finish the picture (fewer wrong paints, more stars).
 *
 * The pictures are geometry (areas the finger can hit): circles, ellipses, rectangles and polygons in a 300 × 300
 * box, painted in order (later ones on top); `lines` and `dots` are the drawing's details, not areas.
 */

export const SIZE = 300;

/** The box of paints: red, orange, yellow, light green, green, light blue, blue, purple, pink, brown. */
export const PALETTE = [0xe53935, 0xfb8c00, 0xfdd835, 0x9ccc65, 0x43a047, 0x4fc3f7, 0x1e88e5, 0x8e24aa, 0xf06292, 0x8d6e63];
const [R, O, Y, LG, G, LB, B, P, PK, BR] = PALETTE.map((_, i) => i);

export type Shape =
    | { kind: 'circle'; x: number; y: number; r: number }
    | { kind: 'ellipse'; x: number; y: number; rx: number; ry: number; turn?: number }
    | { kind: 'rect'; x: number; y: number; w: number; h: number; round?: number }
    | { kind: 'poly'; points: number[] };

export interface Area {
    shape: Shape;
    /** The sample's colour (an index in PALETTE). */
    colour: number;
}

export interface Picture {
    id: string;
    name: string;
    areas: Area[];
    /** Details drawn over the areas: lines (x, y pairs) and dots [x, y, r]. */
    lines: number[][];
    dots: number[][];
}

const circle = (x: number, y: number, r: number, colour: number): Area => ({ shape: { kind: 'circle', x, y, r }, colour });
const ellipse = (x: number, y: number, rx: number, ry: number, colour: number, turn = 0): Area => ({ shape: { kind: 'ellipse', x, y, rx, ry, turn }, colour });
const rect = (x: number, y: number, w: number, h: number, colour: number, round = 0): Area => ({ shape: { kind: 'rect', x, y, w, h, round }, colour });
const poly = (points: number[], colour: number): Area => ({ shape: { kind: 'poly', points }, colour });

/** Six petals round a middle, in two colours by turns. */
const petals = (x: number, y: number, d: number, a: number, b: number): Area[] =>
    [0, 1, 2, 3, 4, 5].map((k) => {
        const angle = (k / 6) * Math.PI * 2 - Math.PI / 2;
        return ellipse(x + Math.cos(angle) * d, y + Math.sin(angle) * d, 24, 15, k % 2 ? b : a, angle);
    });

export const PICTURES: Picture[] = [
    {
        id: 'house',
        name: 'Къщичка',
        areas: [rect(0, 232, 300, 68, G), circle(250, 52, 30, Y), ellipse(78, 58, 48, 22, LB), rect(186, 72, 24, 50, BR), rect(72, 132, 150, 100, O), poly([52, 138, 147, 62, 242, 138], R), rect(127, 172, 40, 60, BR, 6), rect(88, 150, 30, 30, LB), rect(178, 150, 30, 30, LB)],
        lines: [[103, 150, 103, 180], [88, 165, 118, 165], [193, 150, 193, 180], [178, 165, 208, 165]],
        dots: [[158, 204, 3.5]],
    },
    {
        id: 'fish',
        name: 'Рибка',
        areas: [poly([30, 300, 42, 232, 26, 190, 46, 150, 58, 190, 48, 232, 62, 300], G), circle(250, 62, 14, LB), circle(272, 100, 10, LB), poly([80, 150, 28, 100, 42, 150, 28, 200], O), poly([118, 104, 160, 52, 190, 106], R), poly([132, 196, 150, 242, 178, 200], R), ellipse(155, 150, 90, 58, Y), ellipse(140, 150, 13, 52, O), circle(210, 136, 14, LB)],
        lines: [[186, 120, 178, 150, 186, 180], [236, 162, 226, 168]],
        dots: [[213, 136, 6]],
    },
    {
        id: 'ice-cream',
        name: 'Сладолед',
        areas: [poly([108, 168, 192, 168, 150, 292], O), circle(122, 158, 32, PK), circle(178, 158, 32, LG), circle(150, 112, 34, BR), circle(150, 68, 13, R)],
        lines: [[122, 196, 156, 262], [178, 196, 144, 262], [150, 196, 168, 232], [150, 196, 132, 232], [150, 56, 160, 38]],
        dots: [],
    },
    {
        id: 'snowman',
        name: 'Снежко',
        areas: [ellipse(150, 282, 145, 22, B), circle(150, 226, 56, LB), circle(150, 146, 42, LB), circle(150, 80, 32, LB), rect(112, 106, 76, 14, R, 6), rect(160, 112, 14, 40, R, 5), rect(126, 18, 48, 36, P, 4), rect(110, 50, 80, 10, P, 4), poly([150, 80, 190, 89, 150, 99], O)],
        lines: [[110, 140, 70, 112], [80, 118, 72, 100], [190, 140, 230, 112], [220, 118, 232, 104], [138, 100, 150, 104, 162, 100]],
        dots: [[139, 72, 4], [161, 72, 4], [150, 140, 4], [150, 160, 4], [150, 210, 5], [150, 236, 5]],
    },
    {
        id: 'boat',
        name: 'Лодка',
        areas: [circle(58, 58, 28, Y), ellipse(228, 58, 42, 18, LB), rect(0, 222, 300, 78, B), rect(147, 48, 7, 150, BR), poly([154, 48, 188, 58, 154, 70], R), poly([145, 62, 145, 182, 66, 182], PK), poly([156, 82, 156, 182, 218, 182], P), poly([48, 192, 252, 192, 222, 242, 78, 242], O)],
        lines: [[0, 266, 25, 258, 50, 266, 75, 258, 100, 266], [200, 266, 225, 258, 250, 266, 275, 258, 300, 266], [100, 286, 125, 278, 150, 286, 175, 278, 200, 286]],
        dots: [],
    },
    {
        id: 'flower',
        name: 'Цвете',
        areas: [poly([112, 232, 188, 232, 178, 292, 122, 292], O), rect(102, 220, 96, 18, R, 6), rect(146, 118, 8, 104, G), ellipse(122, 182, 30, 12, LG, -0.5), ellipse(178, 166, 30, 12, LG, 0.5), ...petals(150, 100, 36, PK, P), circle(150, 100, 20, Y)],
        lines: [],
        dots: [],
    },
    {
        id: 'butterfly',
        name: 'Пеперуда',
        areas: [ellipse(102, 112, 58, 40, P, -0.6), ellipse(198, 112, 58, 40, P, 0.6), ellipse(112, 192, 40, 30, PK, 0.5), ellipse(188, 192, 40, 30, PK, -0.5), circle(92, 104, 15, Y), circle(208, 104, 15, Y), circle(110, 196, 11, LB), circle(190, 196, 11, LB), ellipse(150, 152, 12, 62, BR), circle(150, 84, 16, BR)],
        lines: [[144, 70, 128, 40], [156, 70, 172, 40]],
        dots: [[128, 40, 4], [172, 40, 4]],
    },
    {
        id: 'car',
        name: 'Кола',
        areas: [rect(0, 244, 300, 56, G), poly([88, 152, 116, 104, 196, 104, 226, 152], R), rect(36, 150, 228, 70, R, 18), poly([106, 148, 124, 114, 152, 114, 152, 148], LB), poly([160, 148, 160, 114, 190, 114, 210, 148], LB), circle(94, 222, 26, BR), circle(206, 222, 26, BR), circle(94, 222, 10, Y), circle(206, 222, 10, Y), circle(248, 172, 11, Y)],
        lines: [[156, 154, 156, 214], [166, 172, 180, 172]],
        dots: [],
    },
];

export interface Level {
    /** The pictures of this age (indices in PICTURES); colouring like a sample. */
    pictures: number[];
    sample: boolean;
}

const ALL = PICTURES.map((_, i) => i);
export const LEVELS: Record<string, Level> = {
    easy: { pictures: ALL.filter((i) => PICTURES[i].areas.length <= 9), sample: false },
    medium: { pictures: ALL, sample: false },
    hard: { pictures: ALL, sample: true },
};

/** Stars of a finished picture: free colouring is always three; like a sample, fewer for wrong paints. */
export function starsFor(sample: boolean, mistakes: number): number {
    if (!sample) return 3;
    return mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1;
}

/** Whether a point (in the picture's box) is inside a shape. */
export function inside(shape: Shape, x: number, y: number): boolean {
    if (shape.kind === 'circle') return (x - shape.x) ** 2 + (y - shape.y) ** 2 <= shape.r ** 2;
    if (shape.kind === 'ellipse') {
        const turn = -(shape.turn ?? 0);
        const dx = x - shape.x;
        const dy = y - shape.y;
        const u = dx * Math.cos(turn) - dy * Math.sin(turn);
        const v = dx * Math.sin(turn) + dy * Math.cos(turn);
        return (u / shape.rx) ** 2 + (v / shape.ry) ** 2 <= 1;
    }
    if (shape.kind === 'rect') return x >= shape.x && x <= shape.x + shape.w && y >= shape.y && y <= shape.y + shape.h;
    const p = shape.points;
    let hit = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
        const [xi, yi, xj, yj] = [p[i], p[i + 1], p[j], p[j + 1]];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
}

/** The topmost area under a point, or null. */
export function areaAt(picture: Picture, x: number, y: number): number | null {
    for (let k = picture.areas.length - 1; k >= 0; k--) if (inside(picture.areas[k].shape, x, y)) return k;
    return null;
}

/** The next number of a seeded random (Park–Miller): the value in [0, 1) and the new seed. */
export function nextRandom(seed: number): { value: number; seed: number } {
    const s = (seed * 16807) % 2147483647 || 1;
    return { value: (s - 1) / 2147483646, seed: s };
}
