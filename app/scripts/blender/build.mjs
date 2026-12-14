import { buildSync } from 'esbuild';
import { Texture } from 'three';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../.blender');
mkdirSync(out, { recursive: true });
const source = buildSync({
    entryPoints: [resolve(here, '../../src/components/SamuraiRig.ts')],
    platform: 'node',
    bundle: true,
    format: 'cjs',
    external: ['three', 'three/*'],
    write: false,
}).outputFiles[0].text;
const mod = {};
new Function('module', 'require', source)(mod, createRequire(import.meta.url));
const { buildGuardian, pose, durations } = mod.exports;
const rig = buildGuardian(
    ...['costume', 'weave', 'face', 'profile'].map((name) => {
        const t = new Texture();
        t.name = name;
        return t;
    }),
);
for (const [key, obj] of Object.entries(rig)) if (obj.isObject3D) obj.name = key;
for (const limb of rig.limbs)
    for (const [key, obj] of Object.entries(limb)) if (obj.isObject3D && !obj.name) obj.name = key + (limb.s > 0 ? '.L' : '.R');
const objects = [],
    nodes = [],
    materials = [],
    indices = new Map(),
    mats = new Map();
const array = (attr) => (attr ? Array.from(attr.array) : undefined);
rig.root.traverse((o) => {
    if (o.name === 'LegacyKnot' || (o.parent && !indices.has(o.parent))) return;
    const i = nodes.length;
    indices.set(o, i);
    objects.push(o);
    const n = { name: o.name || 'Part_' + i, bone: o.userData.poseBone, parent: indices.get(o.parent) };
    nodes.push(n);
    if (!o.isMesh) return;
    const g = o.geometry,
        a = g.attributes,
        m = o.material;
    if (!mats.has(m)) {
        mats.set(m, materials.length);
        materials.push({
            color: m.color.toArray(),
            metal: m.metalness,
            rough: m.roughness,
            map: m.map?.name,
            offset: m.map?.offset.toArray(),
            repeat: m.map?.repeat.toArray(),
        });
    }
    Object.assign(n, {
        material: mats.get(m),
        vertices: array(a.position),
        indices: array(g.index),
        uv: array(a.uv),
        profile: array(a.portraitUV),
        morphs: g.morphAttributes.position?.map((attr) => ({ name: attr.name, points: array(attr) })),
    });
});
const clips = [];
let frame = 1;
for (const [name, duration] of Object.entries(durations)) {
    clips.push({ name, frame });
    const count = Math.round(duration * 30);
    for (let k = 0; k <= count; k++, frame++) {
        pose(rig, name, (k * duration) / count);
        objects.forEach((o, i) => {
            const key = [
                ...o.position.toArray(),
                ...o.quaternion.toArray(),
                ...o.scale.toArray(),
                ...(o.morphTargetInfluences ?? []),
            ];
            const n = nodes[i];
            n.keys ??= [];
            n.keys.push(key);
        });
    }
}
for (const n of nodes) if (n.keys.every((row) => row.every((v, j) => n.keys[0][j] === v))) n.keys.length = 1;
writeFileSync(
    resolve(out, 'rig.json'),
    JSON.stringify({ nodes, materials, clips, frames: frame - 1 }, (_, v) =>
        typeof v === 'number' ? Math.round(v * 1e7) / 1e7 : v,
    ),
);
execFileSync(
    process.env.BLENDER_BIN || 'blender',
    ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python', resolve(here, 'studio.py')],
    { stdio: 'inherit' },
);
