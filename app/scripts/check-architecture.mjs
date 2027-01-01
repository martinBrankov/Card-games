/**
 * Package boundaries (each package may import only the ones listed):
 *
 *   docs        → core (data-only modules)        npm: virtual:docs-model, virtual:docs-guide
 *   core        → game, components, elements      npm: anything   (game: only game/base/* and `import type`)
 *   game        → components                      npm: rxjs, xstate   (no pixi.js: only components go on the scene)
 *   components  → elements                        npm: pixi.js, rxjs, three   (three only behind a dynamic import)
 *   elements    → (nothing)                       npm: pixi.js, rxjs
 *
 * Outside `src/`: `shared/` (code shared with the lobby, backoffice and servers) may be used by core, docs and
 * the pages – never by elements, components or game, which get everything through config and DI. No package
 * imports another project (lobby/, design/, server/ …).
 *
 * The game package talks to the page only through `GameHost`: no `localStorage`, `document`, `window`,
 * `location`, `navigator`, `fetch` in it.
 *
 * Pages (the .ts files directly in src/: play.ts, showcase.ts, …) only start core: they may import core,
 * the other page helpers (playControls, playerAccess) and ../../shared, no npm package. The standalone
 * prototypes in STANDALONE are the known exceptions; a new one must be added there on purpose (and to
 * docs/agents/codebase-map.md), so the layering cannot be bypassed by a file in the wrong folder.
 * Static `import … from`, `export … from`, side-effect `import '…'` and dynamic `import('…')` are all checked.
 *
 * Run: node scripts/check-architecture.mjs   (part of `npm run build`)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// app/src, wherever the script is started from (repo root or app/)
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const REPO = resolve(SRC, '../..');

const PACKAGES = {
    elements: { imports: [], npm: ['pixi.js', 'rxjs'] },
    components: { imports: ['elements'], npm: ['pixi.js', 'rxjs', 'three'] },
    game: { imports: ['components'], npm: ['rxjs', 'xstate'] },
    core: { imports: ['game', 'components', 'elements'], npm: null },
    docs: { imports: ['core'], npm: ['virtual:docs-model', 'virtual:docs-guide'] },
};

/** Who may import the repo's `shared/` folder. */
const SHARED_USERS = ['core', 'docs', 'page'];

/** Page globals the game package must reach through GameHost instead. */
const PAGE_GLOBALS = /(?:(?<![.\w$])|(?<=globalThis\.))(localStorage|sessionStorage|indexedDB|document|window|location|navigator|fetch|XMLHttpRequest)\b(?!\s*\??:)/;
const CAST_GLOBAL = /\bglobalThis\s+as\b[^;\n]*\)\s*\??\.\s*(localStorage|sessionStorage|indexedDB|document|window|location|navigator|fetch|XMLHttpRequest)\b/;

/** Pages that build their own scene instead of starting core (why each one exists). */
const STANDALONE = {
    'samurai-stage.ts': 'rig / animation test stage for the Samurai model',
    'sprint.ts': 'Forest Sprint without the platform renderer, for embedded browsers',
    'wolf.ts': 'Дивият зов on its own page, with a Canvas fallback',
};

/**
 * Known deviations, each with the reason it is still there: `<file relative to src> → <what>`.
 * An entry that no longer matches anything fails the check, so the list only shrinks.
 */
const KNOWN = {
};

const PAGE_IMPORTS = ['core'];

const SUMMARY = 'elements → nothing · components → elements · game → components · core → all · docs → core · pages → core · shared → core, docs, pages';

function files(dir) {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
    });
}

const unix = (p) => p.split(sep).join('/');
const packageOf = (file) => relative(SRC, file).split(sep)[0];
const npmName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
const importRe = /(?:^|[;\s])(?:import|export)\s+(type\s+)?[^'";]*?\bfrom\s+['"]([^'"]+)['"]|(?:^|[;\s])import\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/gm;
/** Every import of a file: `{ spec, typeOnly, dynamic }`. */
const importsOf = (source) => [...source.matchAll(importRe)].map((m) => ({ spec: m[2] ?? m[3] ?? m[4], typeOnly: Boolean(m[1]), dynamic: Boolean(m[4]) }));
/** Source without comments and string / template contents (for the page-globals check). */
const codeOnly = (source) => source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");

const errors = [];
const usedKnown = new Set();
/** Report a deviation unless it is in KNOWN. */
function report(file, what, message) {
    const key = `${unix(relative(SRC, file))} → ${what}`;
    if (key in KNOWN) {
        usedKnown.add(key);
        return;
    }
    errors.push(`${unix(relative(process.cwd(), file))}: ${message}`);
}

const all = files(SRC);
const sources = new Map(all.map((f) => [f, readFileSync(f, 'utf8')]));
/** Files that import three.js statically: they may only be reached through `import()` from the rest. */
const threeModules = new Set(all.filter((f) => importsOf(sources.get(f)).some((i) => !i.dynamic && !i.typeOnly && i.spec === 'three')));

for (const file of all) {
    const pkg = packageOf(file);
    const source = sources.get(file);
    if (pkg.endsWith('.ts')) {
        checkPage(file, pkg, source);
        continue;
    }
    const rules = PACKAGES[pkg];
    if (!rules) continue;
    for (const { spec, typeOnly, dynamic } of importsOf(source)) {
        if (!spec.startsWith('.')) {
            if (rules.npm && !rules.npm.includes(npmName(spec))) report(file, spec, `"${pkg}" must not import npm "${spec}"`);
            continue;
        }
        const target = resolveTarget(file, spec);
        if (!target.startsWith(SRC)) {
            checkOutside(file, pkg, spec, target);
            continue;
        }
        const targetPkg = packageOf(target);
        if (targetPkg !== pkg && PACKAGES[targetPkg] && !rules.imports.includes(targetPkg)) {
            report(file, spec, `"${pkg}" must not import "${targetPkg}" (${spec})`);
        }
        if (pkg === 'core' && targetPkg === 'game' && !typeOnly && !dynamic && !/^game[\\/](base[\\/]|index\.ts$)/.test(relative(SRC, target))) {
            report(file, spec, `core imports a game folder (${spec}): only game/base/* (and \`import type\`), or every game lands in one download`);
        }
        if (!dynamic && !typeOnly && threeModules.has(target) && !threeModules.has(file)) {
            report(file, spec, `imports a three.js module statically (${spec}): load it with import() so three.js stays out of the first download`);
        }
    }
    if (pkg === 'game') {
        const code = codeOnly(source);
        // also behind a cast: `(globalThis as { document?: … }).document`
        const found = code.match(PAGE_GLOBALS) ?? code.match(CAST_GLOBAL);
        if (found) report(file, found[1], `the game package uses the page global "${found[1]}": go through GameHost`);
    }
    if (pkg !== 'core' && /(['"`])\.?\/?asset-packs\//.test(source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))) {
        report(file, 'asset-packs', `builds a path into public/asset-packs: files come through the pack (roles, or host.packUrl in the game's config)`);
    }
}

/** `./x` → the file it means (with .ts, or the folder's index.ts). */
function resolveTarget(file, spec) {
    const base = resolve(dirname(file), spec);
    for (const candidate of [base, `${base}.ts`, join(base, 'index.ts')]) {
        if (sources.has(candidate)) return candidate;
    }
    return base;
}

/** Imports that leave app/src: only `shared/` and only from core, docs and pages. */
function checkOutside(file, pkg, spec, target) {
    const top = unix(relative(REPO, target)).split('/')[0];
    if (top === 'shared' && SHARED_USERS.includes(pkg)) return;
    if (top === 'shared') report(file, spec, `"${pkg}" must not import shared/ (${spec}): it gets settings through config / DI`);
    else report(file, spec, `imports another project (${spec}): app code may only reach shared/`);
}

/** A page may start core and use the page helpers and shared/; the STANDALONE prototypes are allowed anything. */
function checkPage(file, name, source) {
    if (name in STANDALONE || name.endsWith('.d.ts')) return;
    for (const { spec } of importsOf(source)) {
        if (!spec.startsWith('.')) {
            report(file, spec, `a page must not import npm "${spec}" (start core instead, or list it in STANDALONE)`);
            continue;
        }
        const target = resolveTarget(file, spec);
        if (!target.startsWith(SRC)) {
            checkOutside(file, 'page', spec, target);
            continue;
        }
        if (target.endsWith('.css')) continue;
        const targetPkg = packageOf(target);
        const helper = dirname(target) === SRC && !PACKAGES[targetPkg]; // ./playControls, ./playerAccess
        if (!helper && !PAGE_IMPORTS.includes(targetPkg)) report(file, spec, `a page must not import "${targetPkg}" (${spec}) – only core`);
    }
}

for (const name of Object.keys(STANDALONE)) {
    if (!statSync(join(SRC, name), { throwIfNoEntry: false })) errors.push(`STANDALONE lists src/${name}, which no longer exists – remove it from the list`);
}
for (const key of Object.keys(KNOWN)) {
    if (!usedKnown.has(key)) errors.push(`KNOWN lists "${key}", which no longer happens – remove it from the list`);
}

if (errors.length) {
    for (const e of errors) console.error(`✗ ${e}`);
    console.error(`\n${errors.length} architecture violation(s). ${SUMMARY}`);
    process.exit(1);
}
const known = Object.keys(KNOWN).length;
console.log(`✓ architecture: ${SUMMARY}${known ? ` (${known} known deviation${known > 1 ? 's' : ''} listed in KNOWN)` : ''}`);
