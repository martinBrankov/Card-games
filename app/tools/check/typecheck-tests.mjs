/**
 * Typecheck the unit tests (and the app code they import) without node_modules, like typecheck.mjs: the libraries come
 * from their sources in .vendor.
 *
 *   node tools/check/typecheck-tests.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, CHECK, ROOT, SHIMS, SOURCES, TSC, VENDOR, requireSources, requireTool } from './paths.mjs';

requireSources();
mkdirSync(CACHE, { recursive: true });
const tsconfig = {
    compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        lib: ['ES2022', 'DOM', 'DOM.Iterable'],
        strict: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        noFallthroughCasesInSwitch: true,
        isolatedModules: true,
        verbatimModuleSyntax: true,
        skipLibCheck: true,
        types: [],
        noEmit: true,
        paths: {
            '@app/*': [join(ROOT, 'src/*')],
            '@unit/*': [join(CHECK, 'unit/*')],
            'pixi.js': [SOURCES['pixi.js']],
            rxjs: [SOURCES.rxjs],
            xstate: [SOURCES.xstate],
            eventemitter3: [SOURCES.eventemitter3.replace(/index\.js$/, 'index.d.ts')],
            '#is-development': [join(SHIMS, 'is-dev.d.ts')],
        },
    },
    // forward slashes: a Windows path with backslashes does not match as a glob (pixi's mixin .d.ts went missing)
    include: [join(CHECK, 'unit'), join(ROOT, 'src/env.d.ts'), join(VENDOR, 'pixijs/src/**/*.d.ts'), join(SHIMS, 'vite-env.d.ts')].map((path) => path.replaceAll('\\', '/')),
};
const file = join(CACHE, 'tsconfig.tests.json');
writeFileSync(file, JSON.stringify(tsconfig, null, 2));

const result = spawnSync(process.execPath, [requireTool(TSC, 'TypeScript'), '--noEmit', '-p', file], { encoding: 'utf8' });
const ours = (result.stdout + result.stderr).split('\n').filter((line) => !line.includes('.vendor') && /error TS/.test(line));
if (ours.length) {
    console.error(ours.join('\n'));
    console.error(`✗ unit tests typecheck: ${ours.length} error(s)`);
    process.exit(1);
}
console.log('✓ unit tests typecheck');
