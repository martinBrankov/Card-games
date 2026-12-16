/**
 * Typecheck src/.
 *
 * With an `npm ci` (app/node_modules has the pinned libraries) this is exactly what CI runs:
 * `tsc --noEmit` against the published type declarations. Without node_modules (Claude cloud sessions)
 * a tsconfig that extends the repo's points the libraries at their sources in .vendor/; that is an
 * approximation (library sources are compiled with the app's settings), so only errors in our code count.
 *
 *   node tools/check/typecheck.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE, ROOT, SHIMS, SOURCES, TSC, VENDOR, requireSources, requireTool } from './paths.mjs';

// CHECK_TYPES=source forces the cloud-session mode (to see what a session without npm will report).
const INSTALLED = process.env.CHECK_TYPES !== 'source' && ['pixi.js', 'rxjs', 'xstate', 'three', '@types/three', 'typescript'].every((name) => existsSync(join(ROOT, 'node_modules', name, 'package.json')));

requireSources();
mkdirSync(CACHE, { recursive: true });

if (INSTALLED) {
    // The same command as `npm run build` / CI.
    const result = spawnSync(process.execPath, [join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit', '-p', join(ROOT, 'tsconfig.json')], { encoding: 'utf8' });
    const errors = (result.stdout + result.stderr).split('\n').filter((line) => /error TS/.test(line));
    if (result.status !== 0) {
        console.error(errors.join('\n') || result.stdout + result.stderr);
        console.error(`✗ typecheck: ${errors.length || 1} error(s) (tsc with app/node_modules)`);
        process.exit(1);
    }
    console.log('✓ typecheck (tsc with app/node_modules)');
    process.exit(0);
}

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
    console.error(`✗ typecheck: ${ours.length} error(s) (library sources in .vendor – an approximation, see the comment at the top)`);
    process.exit(1);
}
console.log('✓ typecheck (library sources in .vendor)');
