/**
 * Where everything is, for the offline checks (tools/check).
 *
 * The library sources (pixi.js, rxjs, xstate, eventemitter3) are git clones in `.vendor/`
 * (made by setup.sh), so nothing has to be installed from npm. esbuild and TypeScript are taken
 * from the repo's node_modules if there is one, else from the tool folders of the Claude cloud session.
 */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeGameRegistry } from '../../scripts/games.mjs';

export const CHECK = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(CHECK, '../..');
export const VENDOR = process.env.CARD_GAMES_VENDOR ?? join(CHECK, '.vendor');
export const SITE = join(CHECK, '.site');
export const CACHE = join(CHECK, '.cache');
export const SHIMS = join(CHECK, 'shims');

const TOOL_DIRS = [join(ROOT, 'node_modules'), '/opt/npm-tools/node_modules', '/opt/node-tools/node_modules'];

/** The first existing `<tool folder>/<path>`. */
function tool(path) {
    for (const dir of TOOL_DIRS) if (existsSync(join(dir, path))) return join(dir, path);
    return null;
}

export const ESBUILD = tool('esbuild/lib/main.js');
export const TYPESCRIPT = tool('typescript/lib/typescript.js');
export const TSC = tool('typescript/bin/tsc');

/** The library sources the app is built against. */
export const SOURCES = {
    'pixi.js': join(VENDOR, 'pixijs/src/index.ts'),
    rxjs: join(VENDOR, 'rxjs/src/index.ts'),
    xstate: join(VENDOR, 'xstate/packages/core/src/index.ts'),
    eventemitter3: tool('eventemitter3/index.js') ?? join(VENDOR, 'eventemitter3/index.js'),
};

/** Imports of the library sources that are replaced by small shims (see shims/). */
export const SHIMMED = {
    // the real one when it is there: the shim knows no holes (`Graphics.cut()` comes out solid)
    earcut: tool('earcut/src/earcut.js') ?? tool('three/src/extras/lib/earcut.js') ?? join(SHIMS, 'earcut.js'),
    'tiny-lru': join(SHIMS, 'tiny-lru.js'),
    ismobilejs: join(SHIMS, 'ismobilejs.js'),
    'parse-svg-path': tool('parse-svg-path/dist/index.cjs') ?? join(SHIMS, 'empty.js'),
    'gifuct-js': join(SHIMS, 'empty.js'),
    '@xmldom/xmldom': join(SHIMS, 'empty.js'),
    '@pixi/colord': join(SHIMS, 'colord.js'),
    '@pixi/colord/plugins/names': join(SHIMS, 'colord.js'),
    '#is-development': join(SHIMS, 'is-dev.js'),
};

export function requireTool(path, name) {
    if (!path) throw new Error(`${name} not found (looked in ${TOOL_DIRS.join(', ')})`);
    return path;
}

/** Library sources present? Also (re)writes the generated game registry (scripts/games.mjs), which every check builds on. */
export function requireSources() {
    writeGameRegistry();
    const missing = Object.entries(SOURCES).filter(([, path]) => !existsSync(path));
    if (missing.length) throw new Error(`Missing library sources: ${missing.map(([name]) => name).join(', ')}. Run tools/check/setup.sh first.`);
}
