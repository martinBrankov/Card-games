import { engineRegistry as engines } from './games.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
// esbuild from the app's npm install, else the server's tool folder (server/deploy/setup.sh).
const esbuild = [fileURLToPath(new URL('../../app/node_modules/esbuild/lib/main.js', import.meta.url)), '/opt/npm-tools/node_modules/esbuild/lib/main.js']
    .find((path) => existsSync(path));
if (!esbuild) throw Error('esbuild is missing: run `npm ci --prefix app` once');
const { build } = await import(pathToFileURL(esbuild).href);
// --no-site: only the game servers and the bots (a server whose backoffice lives on the site's own domain).
const site = !process.argv.includes('--no-site');
const args = process.argv.slice(2).filter((arg) => arg !== '--no-site');
/** Where the bundles go; tests build into a folder of their own (BUILD_OUT). */
const out = process.env.BUILD_OUT || '.build';
const selected = args.length ? args : Object.keys(engines);
if (selected.some((game) => ['belot', 'chess', 'associations'].includes(game))) selected.push('bots');
for (const id of selected) {
    if (id !== 'bots' && !Object.hasOwn(engines, id)) throw Error('Unsupported game ' + id);
    await build({
        absWorkingDir: root,
        stdin: {
            contents: id === 'bots' ? 'import "./bots/main.mjs";' : 'import "./game.mjs";',
            resolveDir: root,
        },
        plugins: [
            {
                name: 'engine',
                setup(builder) {
                    // The card rules use only pure deck helpers. Keep browser/Pixi initialization out of Node.
                    builder.onResolve({ filter: /^\.\.\/\.\.\/components$/ }, ({ importer }) => {
                        if (importer.replaceAll('\\', '/').endsWith('/game/belot/rules.ts')) {
                            return { path: fileURLToPath(new URL('../../app/src/components/base/decks.ts', import.meta.url)) };
                        }
                    });
                    builder.onResolve({ filter: /^\.\.\/\.\.\/elements$/ }, ({ importer }) => {
                        if (importer.replaceAll('\\', '/').endsWith('/components/base/decks.ts')) {
                            return { path: fileURLToPath(new URL('../../app/src/elements/base/suits.ts', import.meta.url)) };
                        }
                    });
                    builder.onResolve({ filter: /^selected-engine$/ }, () => ({ path: id, namespace: 'engine' }));
                    builder.onLoad({ filter: /.*/, namespace: 'engine' }, () => ({
                        contents: `export { ${engines[id].engine} as Engine } from '../../app/src/game/${id}/server';`,
                        resolveDir: root,
                    }));
                },
            },
        ],
        define: { GAME_ID: JSON.stringify(id) },
        platform: 'node',
        // pg is installed on the server only (npm ci --prefix server/platform) and loaded only to connect.
        external: ['pg'],
        bundle: true,
        format: 'esm',
        target: 'node24',
        outfile: out + '/' + id + '.mjs',
    });
}

// The backoffice (one page for the site and the operators), with the lobby for its preview: served by policy.mjs at /lobby/.
if (site) {
    const { build: buildSite } = await import('../../lobby/build.mjs');
    await buildSite(root + '.build/lobby', { copyBanners: false });
}
