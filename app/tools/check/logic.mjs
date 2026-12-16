/**
 * Runs the game-logic simulations (tools/check/logic/*.sim.ts) in Node: each is bundled with
 * esbuild, with `components` replaced by a Pixi-free stub and rxjs / xstate from .vendor/.
 *
 *   node tools/check/logic.mjs             all of them (bundled one by one, run in parallel)
 *   node tools/check/logic.mjs belot       one
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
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

/** Runs one bundled simulation; resolves with its exit status and output. */
function run(out) {
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [out]);
        let text = '';
        child.stdout.on('data', (chunk) => (text += chunk));
        child.stderr.on('data', (chunk) => (text += chunk));
        child.on('close', (status) => resolve({ status, text }));
    });
}

// Bundling is quick and stays sequential; the simulations (some take seconds) share the cores.
const started = Date.now();
const results = new Array(sims.length);
let next = 0;
async function worker() {
    while (next < sims.length) {
        const i = next++;
        const sim = sims[i];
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
        const t = Date.now();
        results[i] = { ...(await run(out)), seconds: (Date.now() - t) / 1000 };
    }
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(availableParallelism() - 1, 8)) }, worker));

// Some simulations drive their machine with real timers: on a loaded machine (the others running beside them) a
// timer can fire late. A failed one runs once more on its own; only a second failure counts.
for (const [i, sim] of sims.entries()) {
    if (results[i].status === 0) continue;
    const t = Date.now();
    const again = await run(join(CACHE, 'logic', sim.replace(/\.ts$/, '.cjs')));
    if (again.status === 0) results[i] = { ...again, seconds: (Date.now() - t) / 1000, retried: true };
}

let failed = 0;
sims.forEach((sim, i) => {
    const { status, text, seconds, retried } = results[i];
    const lines = text.trim().split('\n');
    if (status !== 0) failed++;
    const note = `${seconds >= 5 ? ` (${seconds.toFixed(0)} s)` : ''}${retried ? ' – passed alone after failing beside the others (timing)' : ''}`;
    console.log(`${status === 0 ? '✓' : '✗'} ${sim}: ${lines[lines.length - 1]}${note}`);
    for (const line of lines.filter((l) => l.startsWith('✗')).slice(0, 10)) console.log(`    ${line}`);
});
console.log(`${failed ? '✗' : '✓'} logic: ${sims.length - failed}/${sims.length} in ${((Date.now() - started) / 1000).toFixed(0)} s`);
process.exit(failed ? 1 : 0);
