/**
 * Package boundaries (each package may import only the ones listed):
 *
 *   docs        → core (data-only modules)        npm: virtual:docs-model, virtual:docs-guide
 *   core        → game, components, elements      npm: anything
 *   game        → components                      npm: rxjs, xstate   (no pixi.js: only components go on the scene)
 *   components  → elements                        npm: pixi.js, rxjs, three
 *   elements    → (nothing)                       npm: pixi.js, rxjs
 *
 * Pages (the .ts files directly in src/: play.ts, showcase.ts, …) only start core: they may import core,
 * the other page helpers (playControls, playerAccess) and ../../shared, no npm package. The standalone
 * prototypes in STANDALONE are the known exceptions; a new one must be added there on purpose (and to
 * docs/agents/codebase-map.md), so the layering cannot be bypassed by a file in the wrong folder.
 * Static `import … from`, `export … from` and dynamic `import('…')` are all checked.
 *
 * Run: node scripts/check-architecture.mjs   (part of `npm run build`)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// app/src, wherever the script is started from (repo root or app/)
const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

const PACKAGES = {
    elements: { imports: [], npm: ['pixi.js', 'rxjs'] },
    components: { imports: ['elements'], npm: ['pixi.js', 'rxjs', 'three'] },
    game: { imports: ['components'], npm: ['rxjs', 'xstate'] },
    core: { imports: ['game', 'components', 'elements'], npm: null },
    docs: { imports: ['core'], npm: ['virtual:docs-model', 'virtual:docs-guide'] },
};

/** Pages that build their own scene instead of starting core (why each one exists). */
const STANDALONE = {
    'carrot.ts': 'Super Rabbit prototype, Pixi + Three in one file; not in the catalog yet',
    'samurai-stage.ts': 'rig / animation test stage for the Samurai model',
    'sprint.ts': 'Forest Sprint without the platform renderer, for embedded browsers',
    'wolf.ts': 'Дивият зов on its own page, with a Canvas fallback',
};
const PAGE_IMPORTS = ['core'];

const SUMMARY = 'elements → nothing · components → elements · game → components · core → all · docs → core · pages → core';

function files(dir) {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
    });
}

const packageOf = (file) => relative(SRC, file).split(sep)[0];
const npmName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
const importRe = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const specs = (source) => [...source.matchAll(importRe)].map((m) => m[1] ?? m[2]);

const errors = [];
for (const file of files(SRC)) {
    const pkg = packageOf(file);
    if (pkg.endsWith('.ts')) {
        checkPage(file, pkg);
        continue;
    }
    const rules = PACKAGES[pkg];
    if (!rules) continue;
    const source = readFileSync(file, 'utf8');
    for (const spec of specs(source)) {
        const where = relative(process.cwd(), file);
        if (!spec.startsWith('.')) {
            if (rules.npm && !rules.npm.includes(npmName(spec))) errors.push(`${where}: "${pkg}" must not import npm "${spec}"`);
            continue;
        }
        const target = resolve(dirname(file), spec);
        if (!target.startsWith(SRC)) continue;
        const targetPkg = packageOf(target);
        if (targetPkg !== pkg && PACKAGES[targetPkg] && !rules.imports.includes(targetPkg)) {
            errors.push(`${where}: "${pkg}" must not import "${targetPkg}" (${spec})`);
        }
    }
}

/** A page may start core and use the page helpers; the STANDALONE prototypes are allowed anything. */
function checkPage(file, name) {
    if (name in STANDALONE || name.endsWith('.d.ts')) return;
    const where = relative(process.cwd(), file);
    for (const spec of specs(readFileSync(file, 'utf8'))) {
        if (!spec.startsWith('.')) {
            errors.push(`${where}: a page must not import npm "${spec}" (start core instead, or list it in STANDALONE)`);
            continue;
        }
        const target = resolve(dirname(file), spec);
        if (!target.startsWith(SRC)) continue; // ../../shared
        const targetPkg = packageOf(target);
        const helper = dirname(target) === SRC && !PACKAGES[targetPkg]; // ./playControls, ./playerAccess
        if (!helper && !PAGE_IMPORTS.includes(targetPkg)) errors.push(`${where}: a page must not import "${targetPkg}" (${spec}) – only core`);
    }
}

for (const name of Object.keys(STANDALONE)) {
    if (!statSync(join(SRC, name), { throwIfNoEntry: false })) errors.push(`STANDALONE lists src/${name}, which no longer exists – remove it from the list`);
}

if (errors.length) {
    for (const e of errors) console.error(`✗ ${e}`);
    console.error(`\n${errors.length} architecture violation(s). ${SUMMARY}`);
    process.exit(1);
}
console.log(`✓ architecture: ${SUMMARY}`);
