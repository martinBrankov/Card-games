import { engineRegistry as engines, processes, withBots } from './games.mjs';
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
/** One bundle per process: its games by id. */
const bundles = processes(selected);
if (withBots(selected)) bundles.push({ name: 'bots', games: [] });
/** What `selected-engine` gives game.mjs: how to make the engine of each game of the process. */
const enginesOf = (games) =>
    games
        .map((game, i) => {
            const { engine, folder } = engines[game];
            return engine
                ? `import { ${engine} } from '../../app/src/game/${game}/server';`
                : `import { online as game${i} } from '../../app/src/game/${folder}/online';`;
        })
        .join('\n') +
    (games.some((game) => !engines[game].engine) ? "\nimport { TableServer } from '../../app/src/game/online/TableServer';" : '') +
    `\nexport const engines = {${games
        .map((game, i) => `${JSON.stringify(game)}: (options) => new ${engines[game].engine ? engines[game].engine + '(options)' : `TableServer(game${i}, options)`}`)
        .join(', ')}};`;
/** What the rules take from the components: the cards and their suits, nothing that draws. */
const CARDS = ['components/base/decks', 'elements/base/suits'].map((file) => `export * from '../../app/src/${file}';`).join('\n');
for (const { name: id, games } of bundles) {
    await build({
        absWorkingDir: root,
        stdin: {
            contents: id === 'bots' ? 'import "../../bots/main.mjs";' : 'import "./game.mjs";',
            resolveDir: root,
        },
        plugins: [
            {
                name: 'engine',
                setup(builder) {
                    // The card rules use only pure deck helpers. Keep browser/Pixi initialization out of Node.
                    builder.onResolve({ filter: /^\.\.\/\.\.\/components$/ }, ({ importer }) => {
                        if (/\/app\/src\/game\//.test(importer.replaceAll('\\', '/'))) return { path: 'cards', namespace: 'engine' };
                    });
                    builder.onResolve({ filter: /^\.\.\/\.\.\/elements$/ }, ({ importer }) => {
                        if (importer.replaceAll('\\', '/').endsWith('/components/base/decks.ts')) {
                            return { path: fileURLToPath(new URL('../../app/src/elements/base/suits.ts', import.meta.url)) };
                        }
                    });
                    builder.onResolve({ filter: /^selected-engine$/ }, () => ({ path: id, namespace: 'engine' }));
                    builder.onLoad({ filter: /.*/, namespace: 'engine' }, ({ path }) => ({
                        contents: path === 'cards' ? CARDS : enginesOf(games),
                        loader: 'ts',
                        resolveDir: root,
                    }));
                },
            },
        ],
        // The rules of the tables are XState machines: from the app's npm install, else from the platform's own.
        nodePaths: [root + 'node_modules'],
        platform: 'node',
        // pg is installed on the server only (npm ci --prefix server/platform) and loaded only to connect.
        external: ['pg'],
        bundle: true,
        format: 'esm',
        target: 'node24',
        outfile: out + '/' + id + '.mjs',
    });
}

// The backoffice (one page for the site and the operators), with the lobby for its preview: served by server/gateway at /lobby/.
if (site) {
    const { build: buildSite } = await import('../../lobby/build.mjs');
    await buildSite(root + '.build/lobby', { copyBanners: false });
}
