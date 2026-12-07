/**
 * The levels of „Прашка“ as data: blocks (wood, stone, glass – squares 26 × 26, planks 104 × 13 lying
 * or standing) and amphorae on and between them; px of the 360 × 500 field, y down, the ground's top at
 * `GROUND`. Built bottom-up with small helpers so every piece rests exactly on the one under it.
 */

export type Material = 'wood' | 'stone' | 'glass';

export interface BlockSpec {
    material: Material;
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface LevelSpec {
    name: string;
    blocks: BlockSpec[];
    jars: { x: number; y: number }[];
    /** Stones for the level. */
    stones: number;
}

export const GROUND = 470;
export const SQUARE = 26;
export const PLANK = { long: 104, short: 13 };
export const JAR = { w: 18, h: 30 };

/** A block whose bottom is at `bottom`, centred on x. */
const block = (material: Material, x: number, bottom: number, w: number, h: number): BlockSpec => ({ material, x, y: bottom - h / 2, w, h });
const square = (m: Material, x: number, bottom: number) => block(m, x, bottom, SQUARE, SQUARE);
const lying = (m: Material, x: number, bottom: number) => block(m, x, bottom, PLANK.long, PLANK.short);
const standing = (m: Material, x: number, bottom: number) => block(m, x, bottom, PLANK.short, PLANK.long);
const jar = (x: number, bottom: number) => ({ x, y: bottom - JAR.h / 2 });

const top = (b: BlockSpec) => b.y - b.h / 2;

function hut(): LevelSpec {
    const l = standing('wood', 232, GROUND);
    const r = standing('wood', 296, GROUND);
    const roof = lying('wood', 264, top(l));
    return { name: 'Колиба', blocks: [l, r, roof], jars: [jar(264, top(roof)), jar(264, GROUND)], stones: 3 };
}

function glassTowers(): LevelSpec {
    const blocks: BlockSpec[] = [];
    for (const x of [222, 300]) for (let i = 0; i < 3; i++) blocks.push(square('glass', x, GROUND - i * SQUARE));
    const bridge = lying('glass', 261, GROUND - 3 * SQUARE);
    blocks.push(bridge);
    return { name: 'Стъклени кули', blocks, jars: [jar(261, top(bridge)), jar(261, GROUND)], stones: 3 };
}

function stoneWall(): LevelSpec {
    const wall = standing('stone', 205, GROUND);
    const l = standing('wood', 262, GROUND);
    const r = standing('wood', 318, GROUND);
    const roof = lying('wood', 290, top(l));
    const cap = square('glass', 290, top(roof));
    return { name: 'Каменна стена', blocks: [wall, l, r, roof, cap], jars: [jar(290, top(cap)), jar(290, GROUND)], stones: 4 };
}

function pyramid(): LevelSpec {
    const blocks: BlockSpec[] = [];
    // four squares 48 apart (the amphorae on the ground stand in the outer gaps), a plank on the middle two,
    // two squares on it and a glass shelf on top
    for (let i = 0; i < 4; i++) blocks.push(square('wood', 190 + i * 48, GROUND));
    // a shorter plank on the middle two only: the amphorae on the ground stand beside it, not under it
    const shelf1 = { ...lying('wood', 262, GROUND - SQUARE), w: 70 };
    blocks.push(shelf1);
    for (const x of [244, 280]) blocks.push(square('wood', x, top(shelf1)));
    const shelf = lying('glass', 262, top(shelf1) - SQUARE);
    blocks.push(shelf);
    return { name: 'Пирамида', blocks, jars: [jar(262, top(shelf)), jar(214, GROUND), jar(310, GROUND)], stones: 4 };
}

function twoFloors(): LevelSpec {
    const blocks: BlockSpec[] = [];
    const floor1L = standing('wood', 224, GROUND);
    const floor1R = standing('wood', 316, GROUND);
    const floor1 = { ...lying('wood', 270, top(floor1L)), w: 110 };
    blocks.push(floor1L, floor1R, floor1);
    const floor2L = standing('glass', 230, top(floor1));
    const floor2R = standing('glass', 310, top(floor1));
    const floor2 = lying('stone', 270, top(floor2L));
    blocks.push(floor2L, floor2R, floor2);
    return { name: 'Два етажа', blocks, jars: [jar(270, GROUND), jar(270, top(floor1)), jar(270, top(floor2))], stones: 4 };
}

function fortress(): LevelSpec {
    const blocks: BlockSpec[] = [];
    // two towers of four squares (stone below, glass above) as tall as the wooden pillars between them,
    // one long roof on all four, glass crenels on the roof
    for (const x of [200, 320]) ['stone', 'stone', 'glass', 'glass'].forEach((m, i) => blocks.push(square(m as Material, x, GROUND - i * SQUARE)));
    const mid = [standing('wood', 238, GROUND), standing('wood', 282, GROUND)];
    blocks.push(...mid);
    const roof = { ...lying('wood', 260, top(mid[0])), w: 150 };
    blocks.push(roof);
    const crenels = [square('glass', 214, top(roof)), square('glass', 306, top(roof))];
    blocks.push(...crenels);
    return { name: 'Крепост', blocks, jars: [jar(260, GROUND), jar(260, top(roof)), jar(214, top(crenels[0])), jar(306, top(crenels[1]))], stones: 5 };
}

export const LEVELS: readonly LevelSpec[] = [hut(), glassTowers(), stoneWall(), pyramid(), twoFloors(), fortress()];
