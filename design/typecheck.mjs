/**
 * Typecheck the design tool (and the app code it imports) and the unit tests of both, without node_modules, like
 * app/tools/check/typecheck.mjs: the libraries come from their sources in app/tools/check/.vendor.
 *
 *   node design/typecheck.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DESIGN = dirname(fileURLToPath(import.meta.url));
const APP = resolve(DESIGN, '../app');
const { CACHE, SHIMS, SOURCES, TSC, VENDOR, requireSources, requireTool } = await import(pathToFileURL(join(APP, 'tools/check/paths.mjs')).href);

requireSources();
mkdirSync(CACHE, { recursive: true });
const tsconfig = {
    extends: join(DESIGN, 'tsconfig.json'),
    compilerOptions: {
        types: [],
        noEmit: true,
        paths: {
            '@app/*': [join(APP, 'src/*')],
            '@unit/*': [join(APP, 'tools/check/unit/*')],
            'pixi.js': [SOURCES['pixi.js']],
            rxjs: [SOURCES.rxjs],
            xstate: [SOURCES.xstate],
            eventemitter3: [SOURCES.eventemitter3.replace(/index\.js$/, 'index.d.ts')],
            '#is-development': [join(SHIMS, 'is-dev.d.ts')],
        },
    },
    // forward slashes: a Windows path with backslashes does not match as a glob (pixi's mixin .d.ts went missing)
    include: [join(DESIGN, 'src'), join(DESIGN, 'tests'), join(APP, 'tools/check/unit'), join(APP, 'src/env.d.ts'), join(VENDOR, 'pixijs/src/**/*.d.ts'), join(SHIMS, 'vite-env.d.ts')].map((path) => path.replaceAll('\\', '/')),
};
const file = join(CACHE, 'tsconfig.design.json');
writeFileSync(file, JSON.stringify(tsconfig, null, 2));

const result = spawnSync(process.execPath, [requireTool(TSC, 'TypeScript'), '--noEmit', '-p', file], { encoding: 'utf8' });
const ours = (result.stdout + result.stderr).split('\n').filter((line) => !line.includes('.vendor') && /error TS/.test(line));
if (ours.length) {
    console.error(ours.join('\n'));
    console.error(`✗ design + unit tests typecheck: ${ours.length} error(s)`);
    process.exit(1);
}
console.log('✓ design + unit tests typecheck');
