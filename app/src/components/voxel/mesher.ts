import type { VoxelPalette, VoxelSize } from './types';

/**
 * Builds the surface of one chunk of a block grid: only the faces between a block and air, each with its atlas tile,
 * a shade per side (the sun from above) and ambient occlusion at the corners (darker where blocks meet), so the
 * blocks read as solid shapes without lights. Plain arrays, no three.js: `VoxelScene` turns them into geometry.
 */

export const CHUNK = 16;

export interface ChunkMesh {
    positions: Float32Array;
    uvs: Float32Array;
    colors: Float32Array;
    indices: Uint32Array;
}

type Face = {
    normal: [number, number, number];
    /** Corners seen from outside, counter-clockwise: left-bottom, right-bottom, right-top, left-top. */
    corners: [number, number, number][];
    shade: number;
    tile: 'top' | 'side' | 'bottom';
};

const FACES: Face[] = [
    { normal: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], shade: 0.82, tile: 'side' },
    { normal: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], shade: 0.82, tile: 'side' },
    { normal: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], shade: 1, tile: 'top' },
    { normal: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.55, tile: 'bottom' },
    { normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0.7, tile: 'side' },
    { normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], shade: 0.7, tile: 'side' },
];
/** Brightness by the number of blocks around a corner (3 = open). */
const OCCLUSION = [0.52, 0.7, 0.85, 1];
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];

/**
 * The faces of the chunk whose lowest corner is (cx, cy, cz) × CHUNK. `inset`: a share of the atlas kept off every
 * tile's edge (half a pixel), so neighbouring tiles never bleed in.
 */
export function meshChunk(size: VoxelSize, grid: Uint8Array, palette: VoxelPalette, cx: number, cy: number, cz: number, inset = 0): ChunkMesh {
    const positions: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const solid = (x: number, y: number, z: number) =>
        x >= 0 && y >= 0 && z >= 0 && x < size.w && y < size.h && z < size.d && grid[(y * size.d + z) * size.w + x] !== 0;
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    const z0 = cz * CHUNK;
    for (let y = y0; y < Math.min(y0 + CHUNK, size.h); y++)
        for (let z = z0; z < Math.min(z0 + CHUNK, size.d); z++)
            for (let x = x0; x < Math.min(x0 + CHUNK, size.w); x++) {
                const block = grid[(y * size.d + z) * size.w + x];
                if (!block) continue;
                const look = palette.blocks[block];
                if (!look) continue;
                for (const face of FACES) {
                    const [nx, ny, nz] = face.normal;
                    if (solid(x + nx, y + ny, z + nz)) continue;
                    const tile = look[face.tile];
                    const u0 = (tile % palette.columns) / palette.columns + inset;
                    const v0 = 1 - (Math.floor(tile / palette.columns) + 1) / palette.rows + inset;
                    const du = 1 / palette.columns - 2 * inset;
                    const dv = 1 / palette.rows - 2 * inset;
                    const base = positions.length / 3;
                    const ao: number[] = [];
                    for (const [k, [ox, oy, oz]] of face.corners.entries()) {
                        positions.push(x + ox, y + oy, z + oz);
                        uvs.push(u0 + UV[k][0] * du, v0 + UV[k][1] * dv);
                        const level = occlusion(solid, x, y, z, face.normal, [ox, oy, oz]);
                        ao.push(level);
                        const light = face.shade * OCCLUSION[level];
                        colors.push(light, light, light);
                    }
                    // Split the quad along the brighter diagonal, so the shading does not show a seam.
                    if (ao[0] + ao[2] >= ao[1] + ao[3]) indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
                    else indices.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
                }
            }
    return {
        positions: new Float32Array(positions),
        uvs: new Float32Array(uvs),
        colors: new Float32Array(colors),
        indices: new Uint32Array(indices),
    };
}

/** How open a corner of a face is: 0 (closed in by two blocks) … 3 (nothing around). */
function occlusion(
    solid: (x: number, y: number, z: number) => boolean,
    x: number, y: number, z: number,
    normal: [number, number, number],
    corner: [number, number, number],
): number {
    // The layer in front of the face, then one step towards the corner along each of the face's two directions.
    const front = [x + normal[0], y + normal[1], z + normal[2]];
    const steps = [0, 1, 2].filter((axis) => normal[axis] === 0).map((axis) => {
        const step = [0, 0, 0];
        step[axis] = corner[axis] ? 1 : -1;
        return step;
    });
    const at = (...moves: number[][]) => {
        const p = [...front];
        for (const m of moves) for (let i = 0; i < 3; i++) p[i] += m[i];
        return solid(p[0], p[1], p[2]);
    };
    const side1 = at(steps[0]);
    const side2 = at(steps[1]);
    if (side1 && side2) return 0;
    return 3 - Number(side1) - Number(side2) - Number(at(steps[0], steps[1]));
}

/** The chunks a change of the cell (x, y, z) touches: its own and the neighbours it borders on. */
export function chunksOf(size: VoxelSize, x: number, y: number, z: number): [number, number, number][] {
    const around = (v: number, limit: number) => {
        const c = Math.floor(v / CHUNK);
        const out = [c];
        if (v % CHUNK === 0 && c > 0) out.push(c - 1);
        if (v % CHUNK === CHUNK - 1 && (c + 1) * CHUNK < limit) out.push(c + 1);
        return out;
    };
    const out: [number, number, number][] = [];
    for (const cx of around(x, size.w)) for (const cy of around(y, size.h)) for (const cz of around(z, size.d)) out.push([cx, cy, cz]);
    return out;
}
