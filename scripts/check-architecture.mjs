/**
 * Package boundaries:
 *   elements   → may import only: elements, pixi.js, rxjs
 *   components → may import only: components, elements, pixi.js, rxjs
 *   core       → may import anything
 * Run: node scripts/check-architecture.mjs   (part of `npm run build`)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const SRC = resolve('src');
const ALLOWED = {
    elements: ['elements'],
    components: ['components', 'elements'],
    core: ['core', 'components', 'elements'],
};

function files(dir) {
    return readdirSync(dir).flatMap((name) => {
        const p = join(dir, name);
        return statSync(p).isDirectory() ? files(p) : p.endsWith('.ts') ? [p] : [];
    });
}

const packageOf = (file) => relative(SRC, file).split(sep)[0];
const importRe = /(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g;

let errors = 0;
for (const file of files(SRC)) {
    const pkg = packageOf(file);
    const allowed = ALLOWED[pkg];
    if (!allowed) continue;
    const source = readFileSync(file, 'utf8');
    for (const [, spec] of source.matchAll(importRe)) {
        if (!spec.startsWith('.')) continue; // npm packages
        const target = resolve(dirname(file), spec);
        if (!target.startsWith(SRC)) continue;
        const targetPkg = packageOf(target);
        if (ALLOWED[targetPkg] && !allowed.includes(targetPkg)) {
            console.error(`✗ ${relative(process.cwd(), file)}: "${pkg}" must not import "${targetPkg}" (${spec})`);
            errors++;
        }
    }
}

if (errors) {
    console.error(`\n${errors} architecture violation(s). elements → nothing · components → elements · core → all`);
    process.exit(1);
}
console.log('✓ architecture: elements → nothing · components → elements · core → all');
