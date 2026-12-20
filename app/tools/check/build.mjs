/**
 * Bundles the three pages (docs, play, showcase) with esbuild into tools/check/.site,
 * the way Vite would, but without node_modules:
 *   - pixi.js, rxjs, xstate come from their sources in .vendor/ (setup.sh);
 *   - a few small libraries pixi.js uses are shims (shims/);
 *   - `virtual:docs-model` / `virtual:docs-guide` are built by scripts/docs-model.mjs;
 *   - the pages' CSS is copied and linked; public/asset-packs is linked in.
 *
 *   node tools/check/build.mjs        then serve tools/check/.site (smoke.py / shot.py do it)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loaderIcons } from '../../scripts/loader-icons.mjs';
import { ESBUILD, ROOT, SHIMMED, SITE, SOURCES, TYPESCRIPT, requireSources, requireTool } from './paths.mjs';

requireSources();
const require = createRequire(import.meta.url);
const esbuild = await import(pathToFileURL(requireTool(ESBUILD, 'esbuild')).href);
const ts = require(requireTool(TYPESCRIPT, 'TypeScript'));
const { buildDocsGuide, buildDocsModel } = await import(pathToFileURL(join(ROOT, 'scripts/docs-model.mjs')).href);

const PAGES = ['index.html', 'play.html', 'showcase.html'];

rmSync(join(SITE, 'out'), { recursive: true, force: true });
mkdirSync(join(SITE, 'out'), { recursive: true });

/** Stand-ins for what Vite does: virtual modules, CSS imports, web workers. */
const vitePlugin = {
    name: 'vite-stand-ins',
    setup(build) {
        build.onResolve({ filter: /^virtual:docs-(model|guide)$/ }, (args) => ({ path: args.path, namespace: 'virtual' }));
        build.onLoad({ filter: /.*/, namespace: 'virtual' }, (args) => ({
            contents: `export default ${JSON.stringify(args.path.endsWith('model') ? buildDocsModel(ts, ROOT) : buildDocsGuide(ROOT))};`,
            loader: 'js',
        }));
        // Templates and inline styles used inside the Belot shadow root.
        build.onResolve({ filter: /\?(raw|inline)$/ }, args => ({
            path: resolve(args.resolveDir, args.path.split('?')[0]), namespace: 'inline',
        }));
        build.onLoad({ filter: /.*/, namespace: 'inline' }, args => ({
            contents: readFileSync(args.path, 'utf8'), loader: 'text',
        }));
        build.onResolve({ filter: /\/players\.png$/ }, args => ({ path: resolve(args.resolveDir, args.path), namespace: 'image' }));
        build.onLoad({ filter: /.*/, namespace: 'image' }, args => ({
            contents: './' + basename(args.path), loader: 'text',
        }));
        build.onResolve({ filter: /\.css$/ }, (args) => ({ path: args.path, namespace: 'css' }));
        build.onLoad({ filter: /.*/, namespace: 'css' }, () => ({ contents: '', loader: 'js' }));
        // Pixi checks image decoding in a worker; this one answers "no", so images load on the main thread.
        build.onResolve({ filter: /^worker:/ }, (args) => ({ path: args.path, namespace: 'worker' }));
        build.onLoad({ filter: /.*/, namespace: 'worker' }, () => ({
            contents:
                'export default class W { constructor() { this.worker = { addEventListener(t, cb) { setTimeout(() => cb({ data: false }), 0); }, terminate() {}, postMessage() {} }; } static revokeObjectURL() {} }',
            loader: 'js',
        }));
    },
};

const icons = loaderIcons();
for (const page of PAGES) {
    const source = readFileSync(join(ROOT, page), 'utf8');
    const html = icons.transformIndexHtml(source) ?? source;
    const match = /<script type="module" src="\/(src\/[^"]+\.ts)"><\/script>/.exec(html);
    if (!match) throw new Error(`${page}: no module script`);
    const entry = join(ROOT, match[1]);
    const out = `out/${basename(entry, '.ts')}.js`;

    await esbuild.build({
        entryPoints: [entry],
        bundle: true,
        format: 'esm',
        outfile: join(SITE, out),
        alias: { ...SOURCES, ...SHIMMED },
        plugins: [vitePlugin],
        loader: { '.frag': 'text', '.vert': 'text', '.wgsl': 'text', '.glsl': 'text' },
        define: { 'import.meta.env.DEV': 'true', __APP_VERSION__: JSON.stringify('dev'), __APP_BUILT_AT__: JSON.stringify(new Date().toISOString()) },
        sourcemap: 'inline',
        target: 'es2022',
        ignoreAnnotations: true,
        logLevel: 'error',
    });

    // the CSS the entry imports, copied and linked from the page
    const css = [...readFileSync(entry, 'utf8').matchAll(/^import '(\.[^']+\.css)';/gm)].map((m) => resolve(dirname(entry), m[1]));
    if (page === 'play.html') {
        const emerald = join(ROOT, 'src/core/belotEmerald');
        css.push(join(ROOT, 'src/playControls.css'), join(emerald, 'fonts.css'));
        for (const asset of ['players.png', 'Lora_700Bold.woff', 'Manrope_400Regular.woff', 'Manrope_700Bold.woff']) {
            copyFileSync(join(emerald, asset), join(SITE, asset));
        }
    }
    for (const file of css) copyFileSync(file, join(SITE, basename(file)));
    const links = css.map((file) => `<link rel="stylesheet" href="${basename(file)}">`).join('');
    writeFileSync(join(SITE, page), html.replace(match[0], `${links}<script type="module" src="${out}"></script>`));
}

// The test page uses the same icons and loader stylesheet as the published game.
mkdirSync(join(SITE, 'src'), { recursive: true });
copyFileSync(join(ROOT, 'src/loading.css'), join(SITE, 'src/loading.css'));
icons.generateBundle.call({
    emitFile({ fileName, source }) {
        const path = join(SITE, fileName);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, source);
    },
});

// The player resolves the title artwork relative to the bundled module.
copyFileSync(join(ROOT, 'src/core/title-plate.webp'), join(SITE, 'out/title-plate.webp'));

const packs = join(SITE, 'asset-packs');
// A junction on Windows: a directory symlink there needs admin rights or developer mode.
if (!existsSync(packs)) symlinkSync(join(ROOT, 'public/asset-packs'), packs, process.platform === 'win32' ? 'junction' : 'dir');
console.log(`✓ built ${PAGES.join(', ')} → ${SITE}`);
