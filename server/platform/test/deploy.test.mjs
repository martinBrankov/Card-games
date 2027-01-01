// server/deploy/update.sh restarts the platform only when a file it runs from changed: the list there must be whole, and
// a real run must notice the change.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { BACKOFFICE_CSP } from '../backoffice-files.mjs';
import { folder } from './service.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const script = readFileSync(resolve(REPO, 'server/deploy/update.sh'), 'utf8');
const hashed = /^platform\(\) \{ \(cd "\$DIR" && cat (.+?) 2>/m.exec(script)[1].split(' ')
    .map((pattern) => new RegExp('^' + pattern.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*') + '$'));
const known = (file) => hashed.some((pattern) => pattern.test(file));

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
    for (const file of services.filter((path) => path.endsWith('.mjs'))) assert.ok(known(file), file);
});

test('update.sh knows every file its services import, and the ones they read once, at the start', () => {
    const files = [...imports(resolve(REPO, 'server/platform/policy.mjs')), ...imports(resolve(REPO, 'server/platform/auth.mjs'))];
    assert.deepEqual([...new Set(files)].filter((file) => !known(file)), []);
    for (const file of ['app/src/game/chess/game.json', 'shared/supabase.json', 'server/platform/supabase-ca.crt']) assert.ok(known(file) && existsSync(resolve(REPO, file)), file);
});

test('the backoffice on admin.gamuko.com has the content policy of our own server, and nobody can frame it', () => {
    const { headers } = JSON.parse(readFileSync(resolve(REPO, 'vercel.json'), 'utf8'));
    const page = Object.fromEntries(headers.filter((h) => new RegExp('^' + h.source + '$').test('/lobby/backoffice/')).flatMap((h) => h.headers.map((x) => [x.key, x.value])));
    assert.deepEqual(page, { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': BACKOFFICE_CSP });
});

// The script itself, on a pretended server: a clone of a small repository, and commands that only note what they were asked.
const sh = process.platform === 'win32' ? ['C:/Program Files/Git/bin/sh.exe'].find(existsSync) : '/bin/sh';
test('update.sh: a new commit asks the platform to start anew, when nobody plays, if one of its files changed, and only then', { skip: sh ? false : 'no sh' }, (t) => {
    const dir = folder(t);
    const [origin, server, bin] = ['origin', 'server', 'bin'].map((name) => join(dir, name));
    const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' }).trim();
    mkdirSync(origin);
    git(origin, 'init', '-q', '-b', 'main');
    const write = (files) => {
        for (const [path, text] of Object.entries(files)) {
            mkdirSync(dirname(join(origin, path)), { recursive: true });
            writeFileSync(join(origin, path), text);
        }
        git(origin, 'add', '-A');
        git(origin, 'commit', '-q', '-m', 'x');
        return git(origin, 'rev-parse', 'HEAD');
    };
    write({ 'server/platform/policy.mjs': '1', 'server/platform/bots/main.mjs': '1', 'server/platform/package-lock.json': '1', 'app/src/game/chess/game.json': '1', 'app/src/game/chess/ChessGame.ts': '1', 'shared/siteRules.ts': '1', '.gitignore': '.build\nnode_modules\n' });
    git(dir, 'clone', '-q', origin, server);
    git(server, 'config', 'core.autocrlf', 'false');
    mkdirSync(join(server, 'server/platform/node_modules/pg'), { recursive: true });
    const log = join(dir, 'log');
    mkdirSync(bin);
    const path = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, process.platform === 'win32' ? '/$1' : '$1:');
    for (const [name, text] of Object.entries({
        curl: `echo "  \\"head_sha\\": \\"$(cat '${path(dir)}/green')\\","`,
        runuser: 'shift 3; exec "$@"', // -u games --
        systemctl: `[ "$1" = is-active ] || echo "$@" >> '${path(log)}'`,
        node: ':', // the builds: nothing new
        npm: ':',
    })) {
        writeFileSync(join(bin, name), '#!/bin/sh\n' + text + '\n');
        chmodSync(join(bin, name), 0o755);
    }
    writeFileSync(join(dir, 'update.sh'), script.replaceAll('\r', '').replace('DIR=/opt/card-games', "DIR='" + path(server) + "'").replace('GAMES="associations flight"', 'GAMES=""'));
    /** Publishes `files` and lets the server update; what was restarted. */
    const update = (files) => {
        writeFileSync(join(dir, 'green'), write(files));
        writeFileSync(log, '');
        const { status, stderr, stdout } = spawnSync(sh, ['-c', `PATH='${path(bin)}':$PATH; export PATH; sh '${path(join(dir, 'update.sh'))}'`], { encoding: 'utf8' });
        assert.equal(status, 0, stdout + stderr);
        assert.equal(git(server, 'rev-parse', 'HEAD'), git(origin, 'rev-parse', 'HEAD'), 'the server has the new commit');
        return readFileSync(log, 'utf8').trim();
    };
    for (const file of ['server/platform/policy.mjs', 'server/platform/bots/main.mjs', 'shared/siteRules.ts', 'app/src/game/chess/game.json'])
        assert.equal(update({ [file]: '2' }), 'kill --kill-whom=main --signal=USR2 card-platform', file);
    assert.equal(update({ 'app/src/game/chess/ChessGame.ts': '2' }), '', 'a file the platform does not run from');
});
