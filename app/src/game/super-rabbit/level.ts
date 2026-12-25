import type { RabbitFoe, RabbitItem, RabbitPad } from '../../components';

/** The sunny forest: the course, from the left edge to the gate. Heights are above the ground. */
export const COURSE = { start: 136, end: 5400 };

/** The high ledges: middle, height, width. */
export const PADS: RabbitPad[] = [
    [415, 135, 234], [708, 265, 215], [1020, 150, 265], [1440, 130, 220],
    [1710, 260, 210], [1950, 385, 230], [2280, 246, 260], [2560, 125, 190],
    [2990, 130, 260], [3300, 270, 240], [3590, 400, 212], [3860, 270, 225],
    [4120, 130, 218], [4500, 145, 250], [4810, 275, 250], [5080, 135, 225],
].map(([x, h, w]) => ({ x, h, w }));

/** Ledges with a crystal or a heart; the others carry three carrots. */
const GEM_PADS = [1, 4, 5, 7, 9, 10, 13, 14];
const HEART_PADS = [3, 11];
export const GEMS = GEM_PADS.length;

const GROUND_CARROTS = [
    214, 275, 336, 565, 626, 870, 931, 992, 1260, 1321, 1382, 1610, 1671, 1732, 2120, 2181, 2242, 2460, 2521, 2800, 2861,
    2922, 3160, 3221, 3490, 3551, 3612, 3990, 4051, 4112, 4280, 4341, 4680, 4741, 4802, 5190, 5251,
];

export function items(): RabbitItem[] {
    const all: RabbitItem[] = GROUND_CARROTS.map((x) => ({ kind: 'carrot', x, h: 56, taken: false }));
    PADS.forEach(({ x, h }, i) => {
        if (GEM_PADS.includes(i)) all.push({ kind: 'gem', x, h: h + 65, taken: false });
        else if (HEART_PADS.includes(i)) all.push({ kind: 'heart', x, h: h + 62, taken: false });
        else for (const side of [-52, 12, 76]) all.push({ kind: 'carrot', x: x + side, h: h + 55, taken: false });
    });
    return all;
}

/** Where each enemy keeps watch, and whether it flies. */
export const POSTS: { x: number; h: number; fly: boolean }[] = [
    [640, 0], [1040, 150], [1220, 0], [1570, 180], [1930, 0], [2300, 246], [2700, 0], [3000, 130],
    [3260, 0], [3600, 240], [3860, 0], [4120, 130], [4490, 0], [4790, 275], [5000, 0],
].map(([x, h], i) => ({ x, h, fly: [3, 5, 9, 13].includes(i) }));

export const foes = (): RabbitFoe[] => POSTS.map((post) => ({ ...post, left: false, beaten: false }));
