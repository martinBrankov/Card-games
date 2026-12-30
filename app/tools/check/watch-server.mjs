/** Bundles and starts logic/watch-server.ts, for watch.py: `node tools/check/watch-server.mjs` prints its port. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CACHE, CHECK, ESBUILD, SHIMMED, SOURCES, requireSources, requireTool } from './paths.mjs';

requireSources();
const esbuild = await import(pathToFileURL(requireTool(ESBUILD, 'esbuild')).href);
const dir = join(CHECK, 'logic');
const outfile = join(CACHE, 'logic', 'watch-server.cjs');
mkdirSync(join(CACHE, 'logic'), { recursive: true });
await esbuild.build({
    entryPoints: [join(dir, 'watch-server.ts')], outfile, bundle: true, platform: 'node', format: 'cjs', logLevel: 'error',
    alias: { rxjs: SOURCES.rxjs, xstate: SOURCES.xstate, '#is-development': SHIMMED['#is-development'] },
    plugins: [{ name: 'components-stub', setup: (build) => build.onResolve({ filter: /\/components$/ }, () => ({ path: join(dir, 'components-stub.ts') })) }],
});
await import(pathToFileURL(outfile).href);
