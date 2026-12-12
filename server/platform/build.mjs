import { build } from '../../app/node_modules/esbuild/lib/main.js';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url));
const engines = { associations: 'AssociationsServer', flight: 'FlightServer' };
for (const id of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(engines)) {
    if (!Object.hasOwn(engines, id)) throw Error('Unsupported game ' + id);
    await build({
        absWorkingDir: root, stdin: {
            contents: 'import "./game.mjs";', resolveDir: root,
        },
        plugins: [{ name: 'engine', setup(builder) {
            builder.onResolve({ filter: /^selected-engine$/ }, () => ({ path: id, namespace: 'engine' }));
            builder.onLoad({ filter: /.*/, namespace: 'engine' }, () => ({
                contents: `export { ${engines[id]} as Engine } from '../../app/src/game/${id}/server';`,
                resolveDir: root
            }));
        } }],
        define: { GAME_ID: JSON.stringify(id) },
        platform: 'node', bundle: true, format: 'esm', target: 'node24', outfile: '.build/' + id + '.mjs'
    });
}
