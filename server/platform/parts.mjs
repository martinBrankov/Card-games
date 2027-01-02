// What each service runs from, as one line `<name> <hash>` per service: update.sh starts anew only those whose line
// changed. Followed from the imports, so nothing has to be listed by hand; what a service reads at its start is in
// services.mjs (`reads`).
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PARTS } from './services.mjs';

const REPO = fileURLToPath(new URL('../../', import.meta.url));
const IMPORT = /^(?:import|export)\b[^'"]*?\bfrom\s+['"](\.{1,2}\/[^'"]+)['"]|^import\s+['"](\.{1,2}\/[^'"]+)['"]|\bimport\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/gm;

/** `file` and every file of the repo it imports, as paths from the root of the repo. */
export function imports(file, found = new Set()) {
    const path = relative(REPO, file).replaceAll('\\', '/');
    // (an import in the text of a generated file leads nowhere)
    if (found.has(path) || !existsSync(file)) return found;
    found.add(path);
    // a bundle has everything inside
    if (!path.includes('/.build/')) for (const [, from, bare, later] of readFileSync(file, 'utf8').matchAll(IMPORT)) imports(resolve(dirname(file), from ?? bare ?? later), found);
    return found;
}
/** Every file the service `name` runs from. */
export function filesOf(name) {
    const { file, reads } = PARTS[name];
    const files = imports(resolve(REPO, 'server/platform', file), imports(resolve(REPO, 'server/platform/serve.mjs')));
    for (const pattern of reads) for (const path of globSync(pattern, { cwd: REPO })) files.add(path.replaceAll('\\', '/'));
    return [...files].sort();
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
    for (const name of Object.keys(PARTS)) {
        const hash = createHash('sha256');
        for (const path of filesOf(name)) hash.update(path + '\0').update(readFileSync(resolve(REPO, path))).update('\0');
        console.log(name + ' ' + hash.digest('hex'));
    }
}
