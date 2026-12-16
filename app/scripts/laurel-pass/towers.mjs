// Run with node scripts/laurel-pass/towers.mjs from app/. One opaque mesh per building,
// in battlefield units, with the origin at the centre of its footprint.
import { writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// GLTFExporter only needs the async binary read when exporting untextured geometry.
globalThis.FileReader ??= class {
    async readAsArrayBuffer(blob) {
        this.result = await blob.arrayBuffer();
        this.onloadend();
    }
};

const { PI, sin, cos } = Math;
const brass = 0xffb025,
    gold = 0xffdc54,
    wood = 0x8c4122,
    oak = 0xbd6727,
    shade = 0x482228;
const stone = [0xc6aa98, 0xd9bea4, 0xba9d91, 0xe7c7aa, 0xcbb1a3, 0xd2b292];

function tower(ballista) {
    const parts = [];
    // Each face of the keep is detailed in its own local frame.
    let turn = 0;
    function put(geometry, color, x, y, z, pitch = 0, roll = 0) {
        geometry.deleteAttribute('uv');
        geometry.rotateX(pitch).rotateZ(roll).translate(x, y, z).rotateY(turn);
        const rgb = new T.Color(color).toArray().map((n) => Math.round(n * 255));
        const colors = new Uint8Array(geometry.attributes.position.count * 3);
        for (let i = 0; i < colors.length; i += 3) colors.set(rgb, i);
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3, true));
        parts.push(geometry);
    }
    const box = (c, x, y, z, w, h, d, pitch, roll) => put(new T.BoxGeometry(w, h, d), c, x, y, z, pitch, roll);
    const drum = (c, x, y, z, top, bottom, h, n = 10, pitch = 0) => put(new T.CylinderGeometry(top, bottom, h, n), c, x, y, z, pitch);
    function pyramid(c, y, top, bottom, h) {
        put(new T.CylinderGeometry(top / Math.SQRT2, bottom / Math.SQRT2, h, 4, 1, false, PI / 4), c, 0, y, 0);
    }
    // Dark recessed joints and individual limestone courses.
    pyramid(0x795952, 29, 39, 50, 57);
    for (let i = 0; i < 4; i++) {
        turn = (i * PI) / 2;
        for (let row = 0; row < 7; row++) {
            const span = 52 - row * 1.82;
            const count = row % 2 ? 4 : 3;
            const w = span / count;
            for (let j = 0; j < count; j++) {
                const c = stone[(i + 2 * row + 5 * j) % stone.length];
                box(c, (j - (count - 1) * 0.5) * w, 4 + 8 * row, span / 2 - 2, w - 0.55, 7.42, 5, -0.106);
            }
        }
        box(0x99827e, -22, 6, 22, 10, 12, 10);
        put(new T.CylinderGeometry(0, 7.1, 7, 4, 1, false, PI / 4), brass, -22, 15.5, 22);
        // Long red standards, hem, gilded diamond and laurel leaves.
        if (!ballista || i !== 0) {
            box(0x70241d, 0, 42, 23, 17, 28, 2);
            box(brass, 0, 42, 24.3, 16, 27, 1);
            box(0xb51020, 0, 43, 25, 13, 26, 1);
            box(0xe53124, -4.5, 43, 25.65, 1.8, 25, 0.5);
            box(gold, 0, 42, 26, 4.5, 4.5, 1, 0, PI / 4);
            for (const sign of [-1, 1]) for (let j = 0; j < 3; j++) box(gold, sign * (2 + j * 1.3), 38 + j * 3, 26, 1.7, 3.8, 1, 0, sign * 0.77);
        } else {
            box(0x402121, 0, 11, 26, 15, 22, 2);
            for (let j = -2; j <= 2; j++) box(wood, j * 2.6, 10, 27.2, 2.25, 20, 1);
            for (const sign of [-1, 1]) box(0xeacdac, sign * 10, 9, 26.5, 4, 18, 5);
            for (let j = -3; j <= 3; j++) {
                const a = (j * PI) / 7;
                box(0xe9c5a5, 10 * sin(a), 17 + 10 * cos(a), 26, 4, 5, 5, 0, -a);
            }
        }
        box(shade, 0, 56, 22, 50, 6, 5);
        box(oak, 0, 58, 24, 51, 3, 4);
        for (const x of [-19, -9, 9, 19]) box(brass, x, 57, 26, 2.8, 5, 3);
        for (const x of [-18, -9, 0, 9, 18]) box(0xd0b298, x, 63, 23, 8.6, 7, 7);
        box(0xe8c5a2, -23, 67, 23, 10, 13, 10);
        box(0xa56638, -23, 73, 23, 11, 2, 11);
        drum(brass, -23, 75, 23, 4, 3, 3);
        drum(0xff6905, -23, 80, 23, 0, 3.7, 10, 7);
        drum(0xffea65, -23, 79, 24, 0, 2.9, 8, 7);
    }
    turn = 0;
    box(shade, 0, 62, 0, 43, 4, 43);
    box(oak, 0, 65, 0, 41, 2, 41);
    const eave = ballista ? 91 : 94;
    const span = ballista ? 40 : 56;
    for (const x of [-1, 1])
        for (const z of [-1, 1]) {
            const d = ballista ? 12 : 16;
            box(wood, x * d, 80, z * d, 5, 31, 5);
            for (const y of [68, eave - 4]) box(brass, x * d, y, z * d, 6.6, 3, 6.6);
        }
    if (ballista) {
        // Stylised silhouette matching the ballista card.
        drum(shade, 0, 69, 7, 10, 13, 6);
        box(oak, 0, 76, 15, 8, 7, 29);
        for (const sign of [-1, 1]) {
            box(0x481e19, sign * 10, 78, 20, 24, 5, 5, 0, -sign * 0.38);
            box(0xb45b26, sign * 10, 79.7, 20.5, 23, 2, 5, 0, -sign * 0.38);
            box(brass, sign * 19, 75, 20, 4, 6, 6);
        }
        drum(0x536179, 0, 80, 32, 0, 5, 11, 6, PI / 2);
    } else {
        // A little helmeted guard in the open watch room.
        drum(0xaa1320, 0, 73, 10, 7, 5, 14);
        drum(0xe8a16b, 0, 83, 10, 5.8, 5, 9);
        drum(0x626678, 0, 88, 10, 4, 7, 6);
        drum(brass, 0, 85, 10, 7, 7, 1.6);
        box(0xe1221a, 0, 91, 9, 4, 5, 11);
        for (const side of [-1, 1]) {
            box(shade, side * 2.5, 83, 15.2, 1.4, 1.8, 1);
            box(0xe8a16b, side * 5, 75, 16, 4, 4, 10);
        }
        box(oak, 0, 76.5, 20, 21, 2.4, 2);
        box(brass, 9, 76.5, 20, 3, 2.4, 3);
    }
    box(shade, 0, eave - 2, 0, span, 4, span);
    box(ballista ? brass : oak, 0, eave, 0, span + 1, 2.5, span + 1);
    // Overlapping terracotta courses with raised hip tiles.
    const rise = ballista ? 13 : 22;
    for (let k = 0; k < 4; k++) {
        const w = span * (1 - k / 4);
        pyramid([0xb63615, 0xe55019, 0xc83512, 0xf8651a][k], eave + ((k + 0.5) * rise) / 4, w - span / 4 + 1, w + 2, rise / 4 + 0.6);
        for (const x of [-1, 1])
            for (const z of [-1, 1]) {
                const d = (w - span / 8) / 2;
                box(ballista ? brass : 0xff782b, x * d, eave + ((k + 0.5) * rise) / 4 + 1, z * d, span / 8 + 1, 3, span / 8 + 1);
            }
    }
    drum(brass, 0, eave + rise, 0, 4, 6, 5, 8);
    if (ballista) {
        drum(wood, 0, 111, 0, 1.2, 1.5, 19);
        for (let i = 0; i < 5; i++) box(i % 2 ? 0xc6141c : 0xed2620, 3 + i * 5, 115 + sin(i * 1.25) * 1.5, 2 * sin(i * 1.1), 5.4, 10 - i, 2);
    }
    drum(gold, 0, ballista ? 122 : 121, 0, 4.5, 9, 6);
    const geometry = mergeGeometries(parts);
    geometry.rotateY(-0.55);
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }));
    mesh.name = ballista ? 'BallistaTower' : 'ArcherTower';
    return mesh;
}

const versions = {};
for (const kind of ['bolt', 'pulse']) {
    const binary = await new GLTFExporter().parseAsync(tower(kind === 'pulse'), { binary: true });
    const bytes = Buffer.from(binary);
    await writeFile(new URL('../../public/asset-packs/laurel-pass/tower-' + kind + '.glb', import.meta.url), bytes);
    versions[kind] = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
}
await writeFile(new URL('../../src/components/laurel-towers.json', import.meta.url), JSON.stringify(versions, null, 4) + '\n');
