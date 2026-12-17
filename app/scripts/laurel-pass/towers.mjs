// Repack the Meshy towers or the village buildings for mobile. Requires ImageMagick.
// node scripts/laurel-pass/towers.mjs <tower folder>  or  node scripts/laurel-pass/towers.mjs <village folder> village
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const source = process.argv[2];
if (process.argv[3] && !['village', 'forge'].includes(process.argv[3])) throw Error('Use forge, village or omit the mode for towers.');
const forge = process.argv[3] === 'forge';
const village = forge || process.argv[3] === 'village';
if (!source) throw Error('Provide the extracted model directory.');
const pack = new URL('../../public/asset-packs/laurel-pass/', import.meta.url);

function chunk(type, bytes) {
    const length = Math.ceil(bytes.length / 4) * 4;
    const result = Buffer.alloc(8 + length, type === 'JSON' ? 32 : 0);
    result.writeUInt32LE(length, 0);
    result.write(type, 4);
    bytes.copy(result, 8);
    return result;
}

// Both files in run 49782539721 have one opaque material and a final, embedded JPEG.
// Leave the vertex, normal, UV and index buffers untouched.
function compact(data) {
    const start = 20 + data.readUInt32LE(12);
    const model = JSON.parse(data.toString('utf8', 20, start));
    const binary = data.subarray(start + 8);
    const image = model.images[0];
    const view = model.bufferViews[image.bufferView];
    if (
        data.toString('ascii', 0, 4) !== 'glTF' ||
        data.readUInt32LE(4) !== 2 ||
        data.readUInt32LE(8) !== data.length ||
        model.nodes.length !== 1 ||
        model.meshes.length !== 1 ||
        model.meshes[0].primitives.length !== 1 ||
        model.buffers.length !== 1 ||
        model.buffers[0].uri ||
        model.images.length !== 1 ||
        image.uri ||
        image.mimeType !== 'image/jpeg' ||
        view !== model.bufferViews.at(-1) ||
        view.byteOffset + view.byteLength > model.buffers[0].byteLength ||
        binary.length !== Math.ceil(model.buffers[0].byteLength / 4) * 4
    )
        throw Error('Unexpected Meshy layout. Review the asset before importing.');
    const jpg = execFileSync('convert', ['jpeg:-', '-resize', '768x768>', '-strip', '-quality', '90', 'jpeg:-'], {
        input: binary.subarray(view.byteOffset, view.byteOffset + view.byteLength),
    });
    view.byteLength = jpg.length;
    const bin = Buffer.concat([binary.subarray(0, view.byteOffset), jpg]);
    model.buffers[0].byteLength = bin.length;
    const output = Buffer.concat([data.subarray(0, 12), chunk('JSON', Buffer.from(JSON.stringify(model))), chunk('BIN\0', bin)]);
    output.writeUInt32LE(output.length, 8);
    return output;
}

const files = {};
const names = forge ? { forge: 'forge' } : village ? { hospital: 'hospital', barracks: 'barracks', farm: 'farm' } : { bolt: 'tower-archer', pulse: 'tower-ballista' };
for (const [kind, name] of Object.entries(names)) {
    files[kind] = compact(await readFile(join(source, name + '.glb')));
}
const registry = new URL('../../src/components/laurel-towers.json', import.meta.url);
const versions = JSON.parse(await readFile(registry, 'utf8'));
for (const [kind, bytes] of Object.entries(files)) {
    await writeFile(new URL((village ? kind : 'tower-' + kind) + '.glb', pack), bytes);
    versions[kind] = createHash('sha256').update(bytes).digest('hex').slice(0, 12);
}
await writeFile(registry, JSON.stringify(versions, null, 4) + '\n');
