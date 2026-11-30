/**
 * Runs the game-logic simulations (tools/check/logic/*.sim.ts) in Node: each is bundled with
 * esbuild, with `components` replaced by a Pixi-free stub and rxjs / xstate from .vendor/.
 *
 *   node tools/check/logic.mjs             all of them
 *   node tools/check/logic.mjs belot       one
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CACHE, CHECK, ESBUILD, SHIMMED, SOURCES, requireSources, requireTool } from './paths.mjs';

requireSources();
const esbuild = await import(pathToFileURL(requireTool(ESBUILD, 'esbuild')).href);
const dir = join(CHECK, 'logic');
const only = process.argv[2];
const sims = readdirSync(dir).filter((name) => name.endsWith('.sim.ts') && (!only || name.startsWith(only)));
const stub = {
    name: 'components-stub',
    setup(build) {
        build.onResolve({ filter: /\/components$/ }, () => ({ path: join(dir, 'components-stub.ts') }));
    },
};

mkdirSync(join(CACHE, 'logic'), { recursive: true });
let failed = 0;
for (const sim of sims) {
    const out = join(CACHE, 'logic', sim.replace(/\.ts$/, '.cjs'));
    await esbuild.build({
        entryPoints: [join(dir, sim)],
        bundle: true,
        platform: 'node',
        format: 'cjs',
        outfile: out,
        alias: { rxjs: SOURCES.rxjs, xstate: SOURCES.xstate, '#is-development': SHIMMED['#is-development'] },
        plugins: [stub],
        logLevel: 'error',
    });
    const run = spawnSync(process.execPath, [out], { encoding: 'utf8' });
    const lines = (run.stdout + run.stderr).trim().split('\n');
    const bad = lines.filter((line) => line.startsWith('✗'));
    if (run.status !== 0) failed++;
    console.log(`${run.status === 0 ? '✓' : '✗'} ${sim}: ${lines[lines.length - 1]}`);
    for (const line of bad.slice(0, 10)) console.log(`    ${line}`);
}
console.log(`${failed ? '✗' : '✓'} logic: ${sims.length - failed}/${sims.length}`);
process.exit(failed ? 1 : 0);
