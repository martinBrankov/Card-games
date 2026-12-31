/**
 * Every check of the lobby (≈ 5 s, no browser):
 *   1. the tests of the pure logic (lobby/tests/*.test.ts, bundled with esbuild, run in Node);
 *   2. the TypeScript typecheck (lobby/tsconfig.json; the app code it imports is Pixi-free);
 *   3. the build into lobby/.site.
 *
 *   node lobby/check.mjs
 * Screenshots: python3 lobby/shot.py (after this).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LOBBY = dirname(fileURLToPath(import.meta.url));
const APP = resolve(LOBBY, '../app');
const CACHE = join(LOBBY, '.cache');

/** A tool from app/node_modules (npm) or the cloud session's tool folders (app/tools/check/paths.mjs). */
async function toolPath(local, key, name) {
    if (existsSync(join(APP, 'node_modules', local))) return join(APP, 'node_modules', local);
    const check = await import(pathToFileURL(join(APP, 'tools/check/paths.mjs')).href);
    return check.requireTool(check[key], name);
}

const esbuild = await import(pathToFileURL(await toolPath('esbuild/lib/main.js', 'ESBUILD', 'esbuild')).href);
const { writeGameRegistry } = await import(pathToFileURL(join(APP, 'scripts/games.mjs')).href);
writeGameRegistry();
mkdirSync(CACHE, { recursive: true });

// 1. tests
let failed = 0;
for (const file of readdirSync(join(LOBBY, 'tests')).filter((f) => f.endsWith('.test.ts'))) {
    const out = join(CACHE, file.replace(/\.ts$/, '.mjs'));
    await esbuild.build({
        entryPoints: [join(LOBBY, 'tests', file)],
        bundle: true,
        format: 'esm',
        platform: 'node',
        outfile: out,
        alias: { '@app': join(APP, 'src') },
        logLevel: 'error',
    });
    const { TESTS } = await import(`${pathToFileURL(out).href}?t=${Date.now()}`);
    for (const [name, run] of TESTS) {
        try {
            await run();
            console.log(`  ✓ ${name}`);
        } catch (e) {
            failed++;
            console.log(`  ✗ ${name}\n      ${e.message}`);
        }
    }
}
if (failed) {
    console.error(`✗ lobby tests: ${failed} failed`);
    process.exit(1);
}
console.log('✓ lobby tests');

// 2. typecheck
const tsc = await toolPath('typescript/bin/tsc', 'TSC', 'TypeScript');
const tsconfig = join(CACHE, 'tsconfig.json');
writeFileSync(
    tsconfig,
    JSON.stringify({
        extends: join(LOBBY, 'tsconfig.json'),
        compilerOptions: { paths: { '@app/*': [join(APP, 'src/*')] } },
        include: [join(LOBBY, 'src'), join(LOBBY, 'tests'), join(LOBBY, '../backoffice/main.ts')],
    }),
);
const typecheck = spawnSync(process.execPath, [tsc, '--noEmit', '-p', tsconfig], { encoding: 'utf8' });
const errors = (typecheck.stdout + typecheck.stderr).split('\n').filter((line) => /error TS/.test(line));
if (errors.length || typecheck.status !== 0) {
    console.error(errors.join('\n') || typecheck.stdout + typecheck.stderr);
    console.error(`✗ lobby typecheck: ${errors.length} error(s)`);
    process.exit(1);
}
console.log('✓ lobby typecheck');

// 3. build (with the browser's own profiles unless LOBBY_AUTH says otherwise: the browser tests of lobby/test_*.py use them)
process.env.LOBBY_AUTH ||= 'local';
const { build, collectBlurs } = await import(pathToFileURL(join(LOBBY, 'build.mjs')).href);
const { stale } = collectBlurs();
if (stale.length) {
    console.error(`✗ no blurred preview (or an old one) of: ${stale.join(', ')}\n  run: python3 lobby/scripts/small.py`);
    process.exit(1);
}
const { out, banners } = await build(join(LOBBY, '.site'));
console.log(`✓ lobby built → ${out} (pictures of ${Object.keys(banners).length} games / kinds / the lobby)`);
