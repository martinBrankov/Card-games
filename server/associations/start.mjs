/**
 * Builds main.ts (and the game's server code from app/src) into one file with esbuild and starts it.
 *
 *   cd app && npm install          (once – brings esbuild)
 *   node server/associations/start.mjs
 *   node server/associations/start.mjs --build-only   (only writes server/associations/.build/server.mjs)
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const candidates = [join(root, 'app/node_modules/esbuild/lib/main.js'), '/opt/npm-tools/node_modules/esbuild/lib/main.js', '/opt/node-tools/node_modules/esbuild/lib/main.js'];
const found = candidates.find((path) => existsSync(path));
if (!found) {
    console.error('esbuild липсва: пусни веднъж `cd app && npm install`.');
    process.exit(1);
}
const esbuild = await import(pathToFileURL(found).href);
const outfile = join(here, '.build', 'server.mjs');
await esbuild.build({
    entryPoints: [join(here, 'main.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile,
    logLevel: 'warning',
});
if (!process.argv.includes('--build-only')) await import(pathToFileURL(outfile).href);
