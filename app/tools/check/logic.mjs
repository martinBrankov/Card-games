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
/** The long simulations, played in so many parts beside each other (`<part>/<parts>` as their argument). */
const PARTS = { 'online.sim.ts': 4 };
const sims = readdirSync(dir).filter((name) => name.endsWith('.sim.ts') && (!only || name.startsWith(only)))
    .flatMap((name) => Array.from({ length: PARTS[name] ?? 1 }, (_, i) => ({ name, part: PARTS[name] ? `${i + 1}/${PARTS[name]}` : '' })));
const stub = {
    name: 'components-stub',
    setup(build) {
        build.onResolve({ filter: /\/components$/ }, () => ({ path: join(dir, 'components-stub.ts') }));
    },
};

mkdirSync(join(CACHE, 'logic'), { recursive: true });

/** Runs one bundled simulation; resolves with its exit status and output. */
function run(out, part) {
    return new Promise((resolve) => {
        const child = spawn(process.execPath, part ? [out, part] : [out]);
        let text = '';
        child.stdout.on('data', (chunk) => (text += chunk));
        child.stderr.on('data', (chunk) => (text += chunk));
        child.on('close', (status) => resolve({ status, text }));
    });
}

// Bundling is quick and stays sequential; the simulations (some take seconds) share the cores.
const started = Date.now();
const results = new Array(sims.length);
const built = {};
const outOf = (name) => join(CACHE, 'logic', name.replace(/\.ts$/, '.cjs'));
let next = 0;
async function worker() {
    while (next < sims.length) {
        const i = next++;
        const { name, part } = sims[i];
        const out = outOf(name);
        await (built[name] ??= esbuild.build({
            entryPoints: [join(dir, name)],
            bundle: true,
            platform: 'node',
            format: 'cjs',
            outfile: out,
            alias: { rxjs: SOURCES.rxjs, xstate: SOURCES.xstate, '#is-development': SHIMMED['#is-development'] },
            plugins: [stub],
            logLevel: 'error',
        }));
        const t = Date.now();
        results[i] = { ...(await run(out, part)), seconds: (Date.now() - t) / 1000 };
    }
}
await Promise.all(Array.from({ length: Math.max(1, Math.min(availableParallelism() - 1, 8)) }, worker));

// Some simulations drive their machine with real timers: on a loaded machine (the others running beside them) a
// timer can fire late. A failed one runs once more on its own; only a second failure counts.
for (const [i, { name, part }] of sims.entries()) {
    if (results[i].status === 0) continue;
    const t = Date.now();
    const again = await run(outOf(name), part);
    if (again.status === 0) results[i] = { ...again, seconds: (Date.now() - t) / 1000, retried: true };
}

let failed = 0;
sims.forEach(({ name, part }, i) => {
    const { status, text, seconds, retried } = results[i];
    const lines = text.trim().split('\n');
    if (status !== 0) failed++;
    const note = `${seconds >= 5 ? ` (${seconds.toFixed(0)} s)` : ''}${retried ? ' – passed alone after failing beside the others (timing)' : ''}`;
    console.log(`${status === 0 ? '✓' : '✗'} ${name}${part && ' ' + part}: ${lines[lines.length - 1]}${note}`);
    for (const line of lines.filter((l) => l.startsWith('✗')).slice(0, 10)) console.log(`    ${line}`);
});
console.log(`${failed ? '✗' : '✓'} logic: ${sims.length - failed}/${sims.length} in ${((Date.now() - started) / 1000).toFixed(0)} s`);
process.exit(failed ? 1 : 0);
