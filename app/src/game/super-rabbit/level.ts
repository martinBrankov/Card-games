import type { RabbitFoe, RabbitItem, RabbitPad } from '../../components';

/** The sunny forest: the course, from the left edge to the gate. Heights are above the ground. */
export const LENGTH = 5400;
export const COURSE = { start: 136, end: LENGTH * 4 };
export const RELICS = ['key', 'acorn', 'feather', 'moon', 'sun'] as const;

/** The high ledges: middle, height, width. */
const BASE: RabbitPad[] = [
    [415, 135, 234], [708, 265, 215], [1020, 150, 265], [1440, 130, 220],
    [1710, 260, 210], [1950, 385, 230], [2280, 246, 260], [2560, 125, 190],
    [2990, 130, 260], [3300, 270, 240], [3590, 400, 212], [3860, 270, 225],
    [4120, 130, 218], [4500, 145, 250], [4810, 275, 250], [5080, 135, 225],
].map(([x, h, w]) => ({ x, h, w }));

/** Ledges with a crystal or a heart; the others carry three carrots. */
const GEM_PADS = [1, 4, 5, 7, 9, 10, 13, 14];
const HEART_PADS = [3, 11];

const GROUND_CARROTS = [
    214, 275, 336, 565, 626, 870, 931, 992, 1260, 1321, 1382, 1610, 1671, 1732, 2120, 2181, 2242, 2460, 2521, 2800, 2861,
    2922, 3160, 3221, 3490, 3551, 3612, 3990, 4051, 4112, 4280, 4341, 4680, 4741, 4802, 5190, 5251,
];

function rewards(pads: RabbitPad[], secret: boolean, shift: (x: number) => number): RabbitItem[] {
    const all: RabbitItem[] = GROUND_CARROTS.map(x => ({ kind: secret ? 'coin' : 'carrot', x: shift(x), h: 56, taken: false }));
    pads.forEach(({ x, h }, i) => {
        if (GEM_PADS.includes(i)) all.push({ kind: 'gem', x, h: h + 65, taken: false });
        else if (HEART_PADS.includes(i)) all.push({ kind: 'heart', x, h: h + 62, taken: false });
        else if (secret) all.push({ kind: 'gem', x, h: h + 65, taken: false });
        else for (const side of [-52, 12, 76]) all.push({ kind: 'carrot', x: x + side, h: h + 55, taken: false });
    });
    return all;
}

/** Where each enemy keeps watch, and whether it flies. */
const POSTS: { x: number; h: number; fly: boolean }[] = [
    [640, 0], [1040, 150], [1220, 0], [1570, 180], [1930, 0], [2300, 246], [2700, 0], [3000, 130],
    [3260, 0], [3600, 240], [3860, 0], [4120, 130], [4490, 0], [4790, 275], [5000, 0],
].map(([x, h], i) => ({ x, h, fly: [3, 5, 9, 13].includes(i) }));

/** Mirror alternate stretches and move the steps and their guards together. */
function stretch(seed: number, offset: number, secret: boolean) {
    const shift = (x: number) => offset + (seed % 2 ? LENGTH - x : x);
    const rise = (h: number) => Math.round(h * [1, 0.88, 1.08, 0.94, 1.03][seed % 5]);
    // Each secret trail has its own sequence of climbs. High steps always have a lower neighbour.
    const trails = [
        [1, 2, 1, 1, 2, 3, 2, 1, 1, 2, 3, 2, 1, 1, 2, 1],
        [1, 2, 3, 2, 1, 1, 2, 3, 2, 1, 1, 2, 3, 2, 1, 1],
        [1, 1, 2, 1, 2, 1, 2, 1, 1, 2, 1, 2, 1, 2, 1, 1],
        [1, 2, 1, 2, 3, 2, 1, 1, 2, 3, 2, 1, 1, 2, 3, 1],
        [1, 2, 3, 1, 2, 3, 2, 1, 2, 1, 2, 3, 2, 1, 2, 1],
    ];
    const tiers = trails[seed % trails.length];
    const pads = BASE.map((p, i) => ({
        x: shift(p.x), h: rise(secret ? tiers[i] * 126 : p.h), w: secret ? Math.max(260, p.w) : p.w + 8 * (seed % 3),
    }));
    const posts = POSTS.map(p => ({ ...p, x: shift(p.x), h: rise(p.h) }));
    for (const post of posts) {
        if (post.h && !post.fly) post.h = pads.find(p => Math.abs(post.x - p.x) < 40)!.h;
    }
    const items = rewards(pads, secret, shift);
    return { pads, posts, items };
}

export function route(level: number, room: number) {
    const secret = room >= 0;
    const sections = Array.from({ length: secret ? 1 : 4 }, (_, i) =>
        stretch((level - 1) * 3 + (secret ? room + 1 : i), LENGTH * i, secret));
    const pads = sections.flatMap(s => s.pads);
    const posts = sections.flatMap(s => s.posts);
    const items = sections.flatMap(s => s.items);
    const foes: RabbitFoe[] = posts.map(post => ({ ...post, left: false, beaten: false }));
    const end = secret ? LENGTH : COURSE.end;
    if (secret) items.push({ kind: RELICS[room], x: end - 65, h: 60, taken: false });
    return { room, end, pads, posts, items, foes };
}

export const PADS = route(1, -1).pads;
export const GEMS = 4 * GEM_PADS.length + RELICS.length * (BASE.length - HEART_PADS.length);
export const ENEMIES = (4 + RELICS.length) * POSTS.length;
export function doors(level: number) {
    // At ground level, away from patrolling ogres. The entrance glimmers through the bushes.
    return [1630, 5510, 10590, 16310, 19950].map(x => level % 2 ? x : COURSE.end - x).sort((a, b) => a - b);
}
