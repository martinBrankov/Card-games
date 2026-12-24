// server/deploy/update.sh restarts the platform only when a file it runs from changed: the list there must be whole.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const script = readFileSync(resolve(REPO, 'server/deploy/update.sh'), 'utf8');
const hashed = /^platform\(\) \{ cat (.+?) 2>/m.exec(script)[1].split(' ')
    .map((pattern) => new RegExp('^' + pattern.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*') + '$'));

/** `file` and every file of the repo it imports, from the root of the repo. */
function imports(file, found = new Set()) {
    const path = relative(REPO, file).replaceAll('\\', '/');
    if (found.has(path)) return found;
    found.add(path);
    for (const [, target] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\b[^'"]*?from\s+['"](\.{1,2}\/[^'"]+)['"]/gm)) imports(resolve(dirname(file), target), found);
    return found;
}

test('update.sh knows the services that run as they are', () => {
    const services = [...readFileSync(resolve(REPO, 'server/platform/serve.mjs'), 'utf8').matchAll(/\brun\('([^']+)'/g)].map((m) => 'server/platform/' + m[1]);
    assert.ok(services.length >= 3, services.join());
    for (const file of services.filter((path) => path.endsWith('.mjs'))) assert.ok(hashed.some((pattern) => pattern.test(file)), file);
});

test('A4: update.sh restarts the platform for every file its services import', { todo: 'review A4' }, () => {
    const files = [...imports(resolve(REPO, 'server/platform/policy.mjs')), ...imports(resolve(REPO, 'server/platform/auth.mjs'))];
    assert.deepEqual([...new Set(files)].filter((file) => !hashed.some((pattern) => pattern.test(file))), []);
});
