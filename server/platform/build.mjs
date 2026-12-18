import { engineRegistry as engines } from './games.mjs';
import { build } from '../../app/node_modules/esbuild/lib/main.js';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const selected = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(engines);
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
        bundle: true,
        format: 'esm',
        target: 'node24',
        outfile: '.build/' + id + '.mjs',
    });
}

// The backoffice (one page for the site and the operators), with the lobby for its preview: served by policy.mjs at /lobby/.
const { build: buildSite } = await import('../../lobby/build.mjs');
await buildSite(root + '.build/lobby', { copyBanners: false });
