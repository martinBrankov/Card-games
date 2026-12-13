/**
 * Package boundaries (each package may import only the ones listed):
 *
 *   docs        → core (data-only modules)        npm: virtual:docs-model, virtual:docs-guide
 *   core        → game, components, elements      npm: anything
 *   game        → components                      npm: rxjs, xstate   (no pixi.js: only components go on the scene)
 *   components  → elements                        npm: pixi.js, rxjs, three
 *   elements    → (nothing)                       npm: pixi.js, rxjs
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

const SUMMARY = 'elements → nothing · components → elements · game → components · core → all · docs → core';

function files(dir) {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
    });
}

const packageOf = (file) => relative(SRC, file).split(sep)[0];
const npmName = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);
const importRe = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g;

const errors = [];
for (const file of files(SRC)) {
    const pkg = packageOf(file);
    const rules = PACKAGES[pkg];
    if (!rules) continue;
    const source = readFileSync(file, 'utf8');
    for (const [, spec] of source.matchAll(importRe)) {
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

if (errors.length) {
    for (const e of errors) console.error(`✗ ${e}`);
    console.error(`\n${errors.length} architecture violation(s). ${SUMMARY}`);
    process.exit(1);
}
console.log(`✓ architecture: ${SUMMARY}`);
