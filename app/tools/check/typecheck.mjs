/**
 * Typecheck src/ without node_modules: a tsconfig that extends the repo's and points the
 * libraries at their sources in .vendor/.
 *
 *   node tools/check/typecheck.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, ROOT, SHIMS, SOURCES, TSC, VENDOR, requireSources, requireTool } from './paths.mjs';

requireSources();
mkdirSync(CACHE, { recursive: true });
const tsconfig = {
    extends: join(ROOT, 'tsconfig.json'),
    compilerOptions: {
        types: [],
        noEmit: true,
        paths: {
            'pixi.js': [SOURCES['pixi.js']],
            rxjs: [SOURCES.rxjs],
            xstate: [SOURCES.xstate],
            eventemitter3: [SOURCES.eventemitter3.replace(/index\.js$/, 'index.d.ts')],
            '#is-development': [join(SHIMS, 'is-dev.d.ts')],
        },
    },
    include: [join(ROOT, 'src'), join(VENDOR, 'pixijs/src/**/*.d.ts'), join(SHIMS, 'vite-env.d.ts')].map(path => path.replaceAll('\\', '/')),
};
const file = join(CACHE, 'tsconfig.json');
writeFileSync(file, JSON.stringify(tsconfig, null, 2));

const result = spawnSync(process.execPath, [requireTool(TSC, 'TypeScript'), '--noEmit', '-p', file], { encoding: 'utf8' });
// Only errors in our code count; the library sources are compiled with other settings.
const ours = (result.stdout + result.stderr).split('\n').filter((line) => line.includes('src/') && !line.includes('.vendor') && /error TS/.test(line));
if (ours.length) {
    console.error(ours.join('\n'));
    console.error(`✗ typecheck: ${ours.length} error(s)`);
    process.exit(1);
}
console.log('✓ typecheck');
