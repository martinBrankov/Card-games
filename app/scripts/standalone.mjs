/** Single-game web distribution, without rewriting the platform registry. */
import { loaderIcons } from './loader-icons.mjs';
import { build } from 'vite';
import { cpSync, copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gamesJson, readGames } from './games.mjs';
import { packFiles } from './pack-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const game = readGames(root).find(g => g.id === process.argv[2]);
if (!game) throw Error('Expected an existing game ID');
const outDir = resolve(root, '../server/platform/.build/web', game.id);
const version = process.env.GITHUB_SHA ?? 'local-' + Date.now();
const catalog = gamesJson([game]);
await build({
    root, configFile: false, publicDir: false, base: './',
    define: {
        __APP_VERSION__: JSON.stringify(version),
        __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
        __SINGLE_GAME__: JSON.stringify(game.id),
    },
    plugins: [loaderIcons(game), {
        name: 'standalone-game',
        enforce: 'pre',
        load(id) {
            if (id.endsWith('/core/game/entries.generated.ts')) {
                return `import {entry} from '../../${game.folder}/entry'; export const GAME_ENTRIES = {'${game.id}': async () => entry};`;
            }
            if (id.endsWith('/core/game/games.generated.ts')) return 'export const GAME_LIST = ' + catalog;
            if (id.endsWith('/src/game/games.generated.ts')) return `export * from './${game.dir}';`;
        },
        transformIndexHtml(html) {
            return html.replace('Card Games · Игра', game.name);
        },
    }],
    build: { target: 'es2022', outDir, emptyOutDir: true, rollupOptions: { input: join(root, 'play.html') } }
});
const packs = join(root, 'public/asset-packs');
const { files, manifests } = packFiles(game, packs);
for (const file of files) {
    const target = join(outDir, 'asset-packs', file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(packs, file), target);
}
for (const [pack, manifest] of Object.entries(manifests)) writeFileSync(join(outDir, 'asset-packs', pack, 'pack.json'), JSON.stringify(manifest));
// The licences of the table's fonts go with them.
cpSync(join(root, 'public/licenses'), join(outDir, 'licenses'), { recursive: true });
writeFileSync(join(outDir, 'version.json'), JSON.stringify({ version }));
writeFileSync(join(outDir, 'games.json'), catalog);
copyFileSync(join(outDir, 'play.html'), join(outDir, 'index.html'));
