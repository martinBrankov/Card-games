/**
 * Which files of public/asset-packs one game needs: the build of a single game (standalone.mjs, for operators and the
 * mobile apps) takes only these, while the site serves every pack. They are
 *   - what the page uses for every game (`PAGE`),
 *   - the pictures of the game's own pack, without the folders of the other games (`games/<other>/`),
 *   - `packFiles` of its game.json: what it takes from another pack or another game's folder, and the files it reads by
 *     name (3D models, `host.packUrl`).
 * The unit test of every game (tools/check/unit/games.ts) starts it and fails when it asks for a file that is not here.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** The table's portraits and fonts (core/emeraldPack.ts) and the sounds (core/SoundBank.ts). */
const PAGE = ['emerald/', 'sfx/'];

/** Every file under `folder`, as a path in the packs with `/`. */
function filesUnder(packs, folder) {
    return readdirSync(join(packs, folder), { withFileTypes: true }).flatMap((entry) => {
        const path = folder + '/' + entry.name;
        return entry.isDirectory() ? filesUnder(packs, path) : [path];
    });
}

/**
 * @param game its `id`, `defaultPack` and `packFiles` (each one the beginning of a path in the packs' folder)
 * @param packs the folder of the packs
 * @returns `files`: the paths to copy; `manifests`: pack id → its pack.json with the roles of these files only
 */
export function packFiles(game, packs) {
    const manifest = (pack) => {
        const file = join(packs, pack, 'pack.json');
        return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    };
    const files = new Set();
    for (const file of Object.values(manifest(game.defaultPack).assets)) {
        if (!file.startsWith('games/') || file.startsWith('games/' + game.id + '/')) files.add(game.defaultPack + '/' + file);
    }
    for (const start of [...PAGE, ...(game.packFiles ?? [])]) {
        const pack = start.split('/')[0];
        const found = start.includes('/') && existsSync(join(packs, pack)) ? filesUnder(packs, pack).filter((file) => file.startsWith(start)) : [];
        if (!found.length) throw new Error(`${game.id}: no file of the asset packs starts with „${start}“ (packFiles in game.json)`);
        for (const file of found) if (file !== pack + '/pack.json') files.add(file);
    }
    const manifests = {};
    for (const pack of new Set([...files].map((file) => file.split('/')[0]))) {
        const whole = manifest(pack);
        if (!whole) continue; // a folder of files read by name
        const { extras: _extras, ...data } = whole;
        manifests[pack] = { ...data, assets: Object.fromEntries(Object.entries(data.assets).filter(([, file]) => files.has(pack + '/' + file))) };
    }
    return { files: [...files].sort(), manifests };
}
