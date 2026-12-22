/**
 * Bundles the design tool (design/src/main.ts) with esbuild into an output folder.
 *
 *   node design/build.mjs                 → design/.site   (checks, local preview)
 *   node design/build.mjs <out folder>    → that folder    (CI: app/dist/design)
 *
 * The tool imports the real app code from `app/src` (alias `@app/…`). Libraries:
 *   - with `app/node_modules` (CI, after `npm install` in app/): pixi.js, rxjs, xstate from there;
 *   - without it (Claude cloud session): their sources in app/tools/check/.vendor (run setup.sh first).
 * Either way there is exactly one copy of each library, shared by the tool and the app code.
 * The app's asset packs are copied next to the page (the games load `asset-packs/<pack>/…`).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DESIGN = dirname(fileURLToPath(import.meta.url));
const APP = resolve(DESIGN, '../app');
const OUT = resolve(process.argv[2] ?? join(DESIGN, '.site'));
const MODULES = join(APP, 'node_modules');
const fromNpm = existsSync(join(MODULES, 'pixi.js'));

const check = await import(pathToFileURL(join(APP, 'tools/check/paths.mjs')).href);
const esbuildPath = fromNpm && existsSync(join(MODULES, 'esbuild/lib/main.js')) ? join(MODULES, 'esbuild/lib/main.js') : check.requireTool(check.ESBUILD, 'esbuild');
const esbuild = await import(pathToFileURL(esbuildPath).href);
if (fromNpm) (await import(pathToFileURL(join(APP, 'scripts/games.mjs')).href)).writeGameRegistry();
else check.requireSources(); // also writes the game registry

const version = (process.env.GITHUB_SHA ?? `local-${Date.now()}`).slice(0, 12);

/** Pixi's worker check (only in the library sources) answers "no": images load on the main thread. */
const workerStub = {
    name: 'worker-stub',
    setup(build) {
        build.onResolve({ filter: /^worker:/ }, (args) => ({ path: args.path, namespace: 'worker' }));
        build.onLoad({ filter: /.*/, namespace: 'worker' }, () => ({
            contents: 'export default class W { constructor() { this.worker = { addEventListener(t, cb) { setTimeout(() => cb({ data: false }), 0); }, terminate() {}, postMessage() {} }; } static revokeObjectURL() {} }',
            loader: 'js',
        }));
        build.onResolve({ filter: /\.css$/ }, (args) => ({ path: args.path, namespace: 'css' }));
        build.onLoad({ filter: /.*/, namespace: 'css' }, () => ({ contents: '', loader: 'js' }));
        // The Emerald table's SVG template and styles (Vite's ?raw / ?inline): the games' frames draw with it.
        build.onResolve({ filter: /\?(raw|inline)$/ }, (args) => ({ path: join(args.resolveDir, args.path.split('?')[0]), namespace: 'inline' }));
        build.onLoad({ filter: /.*/, namespace: 'inline' }, (args) => ({ contents: readFileSync(args.path, 'utf8'), loader: 'text' }));
    },
};

rmSync(join(OUT, 'out'), { recursive: true, force: true });
mkdirSync(join(OUT, 'out'), { recursive: true });

await esbuild.build({
    entryPoints: [join(DESIGN, 'src/main.ts')],
    bundle: true,
    format: 'esm',
    outfile: join(OUT, 'out/design.js'),
    alias: { '@app': join(APP, 'src'), ...(fromNpm ? {} : { ...check.SOURCES, ...check.SHIMMED }) },
    nodePaths: fromNpm ? [MODULES] : [],
    plugins: [workerStub],
    loader: { '.frag': 'text', '.vert': 'text', '.wgsl': 'text', '.glsl': 'text' },
    define: {
        'import.meta.env.DEV': fromNpm ? 'false' : 'true',
        __APP_VERSION__: JSON.stringify(version),
        __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()),
    },
    sourcemap: fromNpm ? false : 'inline',
    minify: fromNpm,
    target: 'es2022',
    ignoreAnnotations: !fromNpm,
    logLevel: 'error',
});

cpSync(join(DESIGN, 'src/styles.css'), join(OUT, 'design.css'));
// A versioned editor link must also load this build's game code and styles.
const html = readFileSync(join(DESIGN, 'index.html'), 'utf8')
    .replace('out/design.js"', `out/design.js?v=${version}"`)
    .replace('design.css"', `design.css?v=${version}"`);
writeFileSync(join(OUT, 'index.html'), html);
writeFileSync(join(OUT, 'version.json'), JSON.stringify({ version }));
mkdirSync(join(OUT, 'data'), { recursive: true });
cpSync(join(DESIGN, 'data'), join(OUT, 'data'), { recursive: true });

// always the app's current packs (a copy left from an earlier build would miss new packs)
const packs = join(OUT, 'asset-packs');
rmSync(packs, { recursive: true, force: true });
if (fromNpm) cpSync(join(APP, 'public/asset-packs'), packs, { recursive: true });
else symlinkSync(join(APP, 'public/asset-packs'), packs, process.platform === 'win32' ? 'junction' : 'dir'); // junction: no admin rights needed on Windows
console.log(`✓ design tool built → ${OUT} (libraries from ${fromNpm ? 'node_modules' : 'sources'})`);
