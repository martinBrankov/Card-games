import type { RabbitFoe, RabbitZone, RabbitItem, RabbitPad } from '../../components';

/** The sunny forest: the course, from the left edge to the gate. Heights are above the ground. */
export const LENGTH = 5400;
// Insert a canyon between stretches, keeping pad, item and enemy indices stable for saves.
export const GAP = { kind: 'gap', x: LENGTH + 660, radius: 660, h: -380 } as const;
const crossing = (level: number) => [1, 2, 3, 1, 2][(level-1)%5];
export const canyon = (level: number) => ({ ...GAP, x: LENGTH * crossing(level) + GAP.radius });
const offset = (i: number, level = 1) => i * LENGTH + (i >= crossing(level) ? GAP.radius * 2 : 0);
export const COURSE = { start: 136, end: offset(4) };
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
    const all: RabbitItem[] = GROUND_CARROTS.map(x => ({ kind: secret ? 'gem' : 'carrot', x: shift(x), h: 56, taken: false }));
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
function stretch(seed: number, offset: number, secret: boolean, level: number) {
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
    const varied = level > 1 && !secret;
    // Distinct spacing and heights for each relic trail, keeping reward indices stable.
    const variant = secret && level > 1 ? (level - 2) * 5 + seed - (level - 1) * 3 : 0;
    const drift = (i: number) => variant ? Math.round(25 * Math.sin(i * 1.8 + variant * 2.4)) : 0;
    const pads = BASE.map((p, i) => ({
        x: shift(p.x + drift(i)), h: rise(secret || varied ? tiers[i] * (126 - variant % 9) : p.h), w: secret || varied ? Math.max(260, p.w) + Math.abs(drift(i)) : p.w + 8 * (seed % 3),
    }));
    const posts = POSTS.map(p => ({ ...p, x: shift(p.x), h: rise(p.h) }));
    for (const post of posts) {
        if (post.h && !post.fly) {
            const pad = pads.find(p => Math.abs(post.x - p.x) < 65)!;
            post.h = pad.h;
            if (variant) post.x = pad.x;
        }
    }
    const items = rewards(pads, secret, shift);
    return { pads, posts, items };
}

export function route(level: number, room: number) {
    const zones: RabbitZone[] = [];
    if (room === 5) {
        const steps = [[], [123, 236], [118, 249, 128], [112, 196, 290], [148, 278, 158, 264]][level - 1];
        const pads = steps.map((h, i) => ({ x: 380 + 263 * i, h, w: 230 }));
        const top = pads.at(-1);
        const items: RabbitItem[] = [{ kind: 'tank', x: top?.x ?? 770, h: (top?.h ?? 0) + 65, taken: false }];
        return { room, end: level === 1 ? 880 : items[0].x + 140, pads, posts: [] as typeof POSTS, foes: [] as RabbitFoe[], items, zones };
    }
    const secret = room >= 0;
    const sections = Array.from({ length: secret ? 1 : 4 }, (_, i) =>
        stretch((level - 1) * 3 + (secret ? room + 1 : i), offset(i,level), secret, level));
    const pads = sections.flatMap(s => s.pads);
    const posts = sections.flatMap(s => s.posts);
    if (level > 1) posts.forEach((post, index) => {
        if (!post.h && index % 4 === level % 4) {
            post.h = 118 + 20 * (index % 3);
            post.fly = true;
        }
    });
    const items = sections.flatMap(s => s.items);
    const lake = (x: number) => ({ kind: 'lake' as const, x, h: -25, radius: 350, floor: -1464 });
    if (secret && level > 1) {
        const path = [...pads].sort((a,b) => a.x - b.x);
        const climb = path.filter(p => p.h > 165 && p.x < 4070);
        const top = climb[(room + level) % climb.length];
        if (top) zones.push({ kind: 'ladder', x: top.x, h: top.h });
        const anchor = path[2 + (room * 3 + level) % 10];
        zones.push({ kind: 'vine', x: anchor.x + 105, h: Math.max(405, anchor.h + 250) });
    }
    if (room === 4) zones.push(lake(LENGTH - 515));
    if (!secret) {
        zones.push(canyon(level));
        for (let i = 0; i < 4; i++) {
            const base = offset(i,level);
            const water = base + [2800, 2480, 3080, 2200, 3330][(level-1)%5];
            const high = pads.slice(i * BASE.length, (i + 1) * BASE.length).sort((a, b) => a.x - b.x)[5];
            zones.push({ kind: 'ladder', x: high.x, h: high.h },
                { kind: 'vine', x: base + 1360, h: 470 }, { kind: 'vine', x: base + 4160, h: 500 },
                { kind: 'tunnel', x: base + 840, h: 78 }, lake(water));
            for (const dx of [-194, 0, 194]) items.push({ kind: 'gem', x: water + dx, h: -156, underwater: true, taken: false });
        }
        for (const z of zones) {
            if (level > 1 && z.kind === 'tunnel') for (const post of posts) {
                if (!post.h && Math.abs(post.x-z.x) < 330) post.x = z.x + Math.sign(post.x-z.x)*405;
            }
            if (z.kind !== 'lake') continue;
            // Keep the water open. Move the two stepping stones and their loot to the banks.
            for (const pad of pads) {
                const dx = pad.x - z.x;
                if (Math.abs(dx) >= z.radius) continue;
                const shift = Math.sign(dx) * (z.radius + 32) - dx;
                for (const item of items) {
                    if (Math.abs(item.x - pad.x) < 84 && Math.abs(item.h - pad.h - 60) < 10) item.x += shift;
                }
                pad.x += shift;
            }
            for (const post of posts) {
                if (Math.abs(z.x - post.x) < z.radius + 50) {
                    post.h = 145;
                    post.fly = true;
                }
            }
            for (const item of items) {
                if (item.kind === 'carrot' && Math.abs(z.x - item.x) < z.radius && item.h === 56) item.h = 16;
            }
        }
    }
    if (room === 4) {
        for (const post of posts) if (Math.abs(post.x - (LENGTH - 515)) < 425) {
            post.h = 185;
            post.fly = true;
        }
    }
    const foes: RabbitFoe[] = posts.map(post => ({ ...post, left: false, beaten: false }));
    const end = secret ? LENGTH : COURSE.end;
    for (const z of zones) if (z.kind === 'lake') {
        items.push({ kind: secret ? 'sun' : 'gem', x: z.x + 1130, h: z.floor + 60, taken: false });
        for (let i = 1; i <= 5; i++) items.push({ kind: 'gem', x: z.x, h: -215 - i * 233, underwater: true, taken: false });
    }
    if (secret && room !== 4) items.push({ kind: RELICS[room], x: end - 65, h: 60, taken: false });
    // Append caches so existing pickup indices stay valid across upgrades.
    const high = pads.filter(p => p.h >= 245).sort((a, b) => a.x - b.x);
    for (const p of high.filter((_, i) => i % 4 === 1)) {
        items.push({ kind: 'chest', x: p.x - p.w * 0.34, h: p.h + 118, taken: false });
    }
    for (const z of zones) if (z.kind === 'lake') {
        items.push({ kind: 'chest', x: z.x + 984, h: z.floor + 52, taken: false });
    }
    return { room, end, pads, posts, items, foes, zones };
}

export const PADS = route(1, -1).pads;
export const GEMS = 12 + 29 + 4 * GEM_PADS.length + RELICS.length * (GROUND_CARROTS.length + BASE.length - HEART_PADS.length);
export const CARROTS = 4 * (GROUND_CARROTS.length + 3 * (BASE.length - HEART_PADS.length - GEM_PADS.length));
export const ENEMIES = (4 + RELICS.length) * POSTS.length;
export function doors(pads: RabbitPad[]) {
    const ordered = [...pads].sort((a, b) => a.x - b.x);
    const sites = [5, 18, 30, 45, 58].map(i => ordered[i]);
    sites.push({ x: 840, h: 0, w: 0 });
    return { doors: sites.map(p => p.x), doorHeights: sites.map(p => p.h) };
}
