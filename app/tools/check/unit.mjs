/**
 * Unit tests: every `*.test.ts` of the folders below, bundled with esbuild and run by Node's own test runner
 * (`node:test`, no packages). The parts and the games are the real ones, with the real Pixi, on a page made of
 * stand-ins (unit/dom.ts), so a test needs no browser.
 *
 *   node tools/check/unit.mjs                all of them
 *   node tools/check/unit.mjs network        the files whose name contains „network“
 *   node tools/check/unit.mjs --coverage     also how much of each source file the tests ran
 *
 * Folders: app/tools/check/unit (the app), design/tests (the design tool), server/platform/test (`*.test.ts` there: the
 * server code that uses the app's rules; its `*.test.mjs` run with plain `node --test`). The logic of each game has its
 * own simulations (logic.mjs), the lobby its own tests (lobby/check.mjs).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CACHE, CHECK, ESBUILD, ROOT, SHIMMED, SOURCES, requireSources, requireTool } from './paths.mjs';

requireSources();
const esbuild = await import(pathToFileURL(requireTool(ESBUILD, 'esbuild')).href);
const args = process.argv.slice(2);
const coverage = args.includes('--coverage');
const only = args.find((arg) => !arg.startsWith('--'));
const REPO = resolve(ROOT, '..');
const FOLDERS = [join(CHECK, 'unit'), join(REPO, 'design/tests'), join(REPO, 'server/platform/test')];
const out = join(CACHE, 'unit');

const tests = FOLDERS.filter(existsSync).flatMap((dir) => readdirSync(dir).filter((name) => name.endsWith('.test.ts')).map((name) => join(dir, name)))
    .filter((file) => !only || file.replaceAll('\\', '/').split('/').at(-1).includes(only));
if (!tests.length) {
    console.error(`✗ no unit test named „${only}“`);
    process.exit(1);
}

/** What the browser builds do with things that are not modules: workers, styles, inlined files. */
const standIns = {
    name: 'stand-ins',
    setup(build) {
        build.onResolve({ filter: /^worker:/ }, ({ path }) => ({ path, namespace: 'worker' }));
        build.onLoad({ filter: /.*/, namespace: 'worker' }, () => ({ contents: 'export default class {}', loader: 'js' }));
        build.onResolve({ filter: /\?(raw|inline)$/ }, ({ path, resolveDir }) => ({ path: resolve(resolveDir, path.split('?')[0]), namespace: 'inline' }));
        build.onLoad({ filter: /.*/, namespace: 'inline' }, ({ path }) => ({ contents: readFileSync(path, 'utf8'), loader: 'text' }));
        build.onResolve({ filter: /\.css$/ }, ({ path }) => ({ path, namespace: 'css' }));
        build.onLoad({ filter: /.*/, namespace: 'css' }, () => ({ contents: '', loader: 'js' }));
    },
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
// One build for all of them, with shared chunks: the library and the app are bundled once.
await esbuild.build({
    entryPoints: tests,
    bundle: true,
    splitting: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    outdir: out,
    outbase: REPO,
    entryNames: '[name]',
    outExtension: { '.js': '.mjs' },
    alias: { ...SOURCES, ...SHIMMED, '@app': join(ROOT, 'src'), '@unit': join(CHECK, 'unit') },
    plugins: [standIns],
    loader: { '.frag': 'text', '.vert': 'text', '.wgsl': 'text', '.glsl': 'text' },
    define: {
        'import.meta.env.DEV': 'globalThis.__DEV__', // unit/dom.ts: true; a test of the published page sets it to false
        __APP_VERSION__: '"test"',
        __APP_BUILT_AT__: '"2026-01-01T00:00:00.000Z"',
        __REPO__: JSON.stringify(REPO.replaceAll('\\', '/')),
    },
    banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" },
    sourcemap: 'linked',
    ignoreAnnotations: true,
    logLevel: 'error',
});

const files = tests.map((file) => join(out, file.replaceAll('\\', '/').split('/').at(-1).replace(/\.ts$/, '.mjs')));
// A test that leaves something running would never end: after this long it fails instead.
const TIMEOUT_MS = 10 * 60_000;
const flags = ['--enable-source-maps', '--test', '--test-reporter=spec', `--test-timeout=${TIMEOUT_MS}`];
if (coverage) flags.push('--experimental-test-coverage', '--test-coverage-exclude=**/.vendor/**', '--test-coverage-exclude=**/unit/**', '--test-coverage-exclude=**/design/tests/**', '--test-coverage-exclude=**/shims/**');
const { status } = spawnSync(process.execPath, [...flags, ...files], { stdio: 'inherit', cwd: REPO });
console.log(`${status ? '✗' : '✓'} unit tests: ${tests.length} file(s)`);
process.exit(status ?? 1);
