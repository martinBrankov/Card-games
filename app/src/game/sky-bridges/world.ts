import { AIR, BASALT, BEACON, CRYSTAL, LEAVES, LOG, MOSS, SOIL, STONE, type Block, type Island, type Vec, type WorldSize } from './types';

/**
 * The islands of one game, from a seed: a chain of floating islands from the start to the beacon, each a disc of moss
 * over soil and stone with a rounded underside, plus two side islands. The gaps on the chain are 3–5 blocks and two
 * islands in a row differ by at most one block in height, so a straight bridge of blocks always connects them (a
 * step up is climbed, a step down is walked); the side islands are higher and ask for stairs.
 */

export const SIZE: WorldSize = { w: 104, h: 40, d: 48 };
/** Islands on the way, the start and the beacon's included. */
const CHAIN = 6;
const GAP = [3, 5] as const;
/** Exposed crystals on each island of the chain after the start, buried ones per island. */
const EXPOSED = 2;
const BURIED = 3;

export interface World {
    size: WorldSize;
    grid: Uint8Array;
    islands: Island[];
    spawn: Vec;
    beacon: Vec;
    /** Crystals in the world (exposed and buried). */
    crystals: number;
}

/** A small seeded random generator (mulberry32): the same seed gives the same islands. */
export function random(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function cell(size: WorldSize, x: number, y: number, z: number): number {
    return (y * size.d + z) * size.w + x;
}

export function inside(size: WorldSize, x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < size.w && y < size.h && z < size.d;
}

/** The block of a cell; outside the grid there is air. */
export function blockAt(size: WorldSize, grid: Uint8Array, x: number, y: number, z: number): Block {
    return inside(size, x, y, z) ? grid[cell(size, x, y, z)] : AIR;
}

/** The highest solid block of a column at or below `from`, or −1. */
export function surface(size: WorldSize, grid: Uint8Array, x: number, z: number, from = size.h - 1): number {
    for (let y = Math.min(from, size.h - 1); y >= 0; y--) if (blockAt(size, grid, x, y, z) !== AIR) return y;
    return -1;
}

/** Builds the world of a seed. */
export function generate(seed: number): World {
    const rand = random(seed);
    const pick = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
    const size = SIZE;
    const grid = new Uint8Array(size.w * size.h * size.d);
    const set = (x: number, y: number, z: number, block: Block) => {
        if (inside(size, x, y, z)) grid[cell(size, x, y, z)] = block;
    };
    const get = (x: number, y: number, z: number) => blockAt(size, grid, x, y, z);

    // The chain: along +x, each island a little aside of the one before (their rows overlap, so bridges are straight).
    const islands: Island[] = [];
    let x = 9;
    let z = Math.floor(size.d / 2);
    let top = 17;
    for (let i = 0; i < CHAIN; i++) {
        const r = i === 0 ? 6 : i === CHAIN - 1 ? 5 : pick(3, 5);
        if (i > 0) {
            const before = islands[i - 1];
            const shift = Math.min(before.r, r) - 2;
            x = before.x + before.r + pick(GAP[0], GAP[1]) + r + 1;
            z = Math.max(r + 4, Math.min(size.d - r - 5, before.z + pick(-shift, shift)));
            top = Math.max(14, Math.min(22, before.top + pick(-1, 1)));
        }
        islands.push({ x, z, r, top, path: true });
    }
    // Two side islands above the chain, each with crystals on top: a detour with stairs.
    for (const at of [1, 3]) {
        const near = islands[at];
        const side = near.z > size.d / 2 ? -1 : 1;
        const r = 3;
        islands.push({ x: near.x + pick(-1, 1), z: near.z + side * (near.r + r + pick(4, 5)), r, top: near.top + pick(2, 3), path: false });
    }
    for (const island of islands) shape(island);

    // Crystals: exposed ones stand on the islands of the chain after the start (and on the side islands), buried ones in their stone.
    let crystals = 0;
    for (const [i, island] of islands.entries()) {
        const exposed = island.path ? (i === 0 || i === CHAIN - 1 ? (i === 0 ? 1 : 0) : EXPOSED) : 3;
        crystals += placeOnTop(island, exposed, CRYSTAL);
        if (island.path && i < CHAIN - 1) crystals += bury(island, BURIED);
    }
    // Trees on the start and on some islands of the chain.
    tree(islands[0], 2);
    for (const island of islands.slice(1, CHAIN - 1)) if (rand() < 0.5) tree(island, 1);

    // The beacon on a basalt plinth in the middle of the last island.
    const last = islands[CHAIN - 1];
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(last.x + dx, last.top, last.z + dz, BASALT);
    const beacon = { x: last.x, y: last.top + 1, z: last.z };
    set(beacon.x, beacon.y, beacon.z, BEACON);

    const start = islands[0];
    const spawn = { x: start.x + 0.5, y: start.top + 1, z: start.z + 0.5 };
    return { size, grid, islands, spawn, beacon, crystals };

    /** Moss on top, soil below it, stone inside, a rounded underside that narrows downwards. */
    function shape(island: Island) {
        const { r } = island;
        for (let dx = -r - 1; dx <= r + 1; dx++)
            for (let dz = -r - 1; dz <= r + 1; dz++) {
                const d = Math.hypot(dx, dz);
                const edge = r + (rand() - 0.5) * 0.9;
                if (d > edge) continue;
                const depth = 2 + Math.floor((edge - d) * 1.25 + rand() * 1.4);
                const cx = island.x + dx;
                const cz = island.z + dz;
                for (let k = 0; k <= depth; k++) set(cx, island.top - k, cz, k === 0 ? MOSS : k <= 2 ? SOIL : STONE);
            }
    }

    /** Columns of the island's top that are inside its disc and free above (not its very centre). */
    function tops(island: Island): Vec[] {
        const out: Vec[] = [];
        for (let dx = -island.r + 1; dx <= island.r - 1; dx++)
            for (let dz = -island.r + 1; dz <= island.r - 1; dz++) {
                if (Math.hypot(dx, dz) > island.r - 0.8 || (dx === 0 && dz === 0)) continue;
                const cx = island.x + dx;
                const cz = island.z + dz;
                if (get(cx, island.top, cz) !== MOSS || get(cx, island.top + 1, cz) !== AIR) continue;
                out.push({ x: cx, y: island.top + 1, z: cz });
            }
        return out;
    }

    /** Up to `count` blocks standing on the top, no two side by side. */
    function placeOnTop(island: Island, count: number, block: Block): number {
        const free = tops(island);
        let placed = 0;
        while (placed < count && free.length) {
            const at = free.splice(Math.floor(rand() * free.length), 1)[0];
            if ([-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => get(at.x + dx, at.y, at.z + dz) !== AIR))) continue;
            set(at.x, at.y, at.z, block);
            placed++;
        }
        return placed;
    }

    /** Crystals in the stone under the top (found by digging down). */
    function bury(island: Island, count: number): number {
        let placed = 0;
        for (let tries = 0; placed < count && tries < 60; tries++) {
            const cx = island.x + pick(-island.r + 1, island.r - 1);
            const cz = island.z + pick(-island.r + 1, island.r - 1);
            const cy = island.top - pick(3, 4);
            if (get(cx, cy, cz) !== STONE) continue;
            set(cx, cy, cz, CRYSTAL);
            placed++;
        }
        return placed;
    }

    /** Trees: a trunk of 3–4 logs under a crown of leaves. */
    function tree(island: Island, count: number) {
        for (let n = 0; n < count; n++) {
            const free = tops(island).filter((at) => Math.hypot(at.x - island.x, at.z - island.z) >= 2.2);
            if (!free.length) return;
            const at = free[Math.floor(rand() * free.length)];
            const clear = [-2, -1, 0, 1, 2].every((dx) => [-2, -1, 0, 1, 2].every((dz) => get(at.x + dx, at.y, at.z + dz) === AIR));
            if (!clear) continue;
            const height = pick(3, 4);
            for (let k = 0; k < height; k++) set(at.x, at.y + k, at.z, LOG);
            const crown = at.y + height - 1;
            for (let dx = -1; dx <= 1; dx++)
                for (let dz = -1; dz <= 1; dz++)
                    for (let dy = 0; dy <= 1; dy++) if (get(at.x + dx, crown + dy, at.z + dz) === AIR) set(at.x + dx, crown + dy, at.z + dz, LEAVES);
            set(at.x, crown + 2, at.z, LEAVES);
        }
    }
}
