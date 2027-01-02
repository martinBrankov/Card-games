// server/deploy/update.sh starts the hub anew and a new instance only when a file they run from changed: the lists there must
// be whole, and a real run must notice the change.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { engineRegistry, processes } from '../games.mjs';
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

test('update.sh starts a new instance when something changed that one runs from, and copies all of it', () => {
    const files = /^instance_files\(\) \{ \(cd "\$DIR" && cat (.+?) 2>/m.exec(script)[1].split(' ');
    const own = [...imports(resolve(REPO, 'server/platform/instance.mjs'))];
    assert.deepEqual(files.filter((file) => !file.includes('/.build/')).sort(), own.sort());
    for (const file of own) assert.ok(script.includes('"$DIR/' + file + '"'), file);
    assert.deepEqual(files.filter((file) => file.includes('/.build/')).map((file) => file.split('/').pop().replace('.mjs', '')).sort(), processes(Object.keys(engineRegistry)).map((p) => p.name).sort());
});

test('Caddy sends every game of every slot to its port', () => {
    const slots = readFileSync(resolve(REPO, 'server/deploy/slots.caddy'), 'utf8');
    // `slot-moved <game> <old port> <port>`: the last one counts
    const ports = Object.fromEntries([...slots.matchAll(/import slot-(?:game|moved) \{args\[0\]\} (\S+)(?: \d\d)? (\d\d)$/gm)].map((m) => [m[1], Number(m[2])]));
    for (const [game, { port }] of Object.entries(engineRegistry)) {
        // the longest path that fits wins; "" takes the rest
        const fits = Object.keys(ports).filter((name) => name !== '""' && game.startsWith(name));
        assert.equal(ports[fits[0] ?? '""'], port, game);
    }
    assert.deepEqual([...slots.matchAll(/import slot (\d\d)$/gm)].map((m) => m[1]), /^SLOTS="(.+)"$/m.exec(script)[1].split(' '));
});

test('update.sh knows the services that run as they are', () => {
    const services = [...readFileSync(resolve(REPO, 'server/platform/serve.mjs'), 'utf8').matchAll(/\brun\('([^']+)'/g)].map((m) => relative(REPO, resolve(REPO, 'server/platform', m[1])).replaceAll('\\', '/'));
    assert.ok(services.length >= 2, services.join());
    for (const file of services.filter((path) => path.endsWith('.mjs'))) assert.ok(known(file), file);
});

test('update.sh knows every file its services import, and the ones they read once, at the start', () => {
    const files = [...imports(resolve(REPO, 'server/platform/policy.mjs')), ...imports(resolve(REPO, 'server/platform/auth.mjs')), ...imports(resolve(REPO, 'server/players/main.mjs'))];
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
test('update.sh: the hub starts anew when one of its files changed; the games get a new instance in a free slot beside the one that runs', { skip: sh ? false : 'no sh' }, (t) => {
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
    write({ 'server/platform/policy.mjs': '1', 'server/players/main.mjs': '1', 'server/platform/package-lock.json': '1', 'app/src/game/chess/game.json': '1', 'app/src/game/chess/ChessGame.ts': '1', 'shared/siteRules.ts': '1', 'server/platform/instance.mjs': '1', 'server/platform/games.mjs': '1', 'server/platform/http.mjs': '1', 'server/platform/.build/tables.mjs': '1', '.gitignore': 'node_modules\n' });
    git(dir, 'clone', '-q', origin, server);
    git(server, 'config', 'core.autocrlf', 'false');
    mkdirSync(join(server, 'server/platform/node_modules/pg'), { recursive: true });
    const log = join(dir, 'log');
    const [etc, active] = [join(dir, 'etc'), join(dir, 'active')];
    for (const folder of [etc, active]) mkdirSync(folder);
    mkdirSync(bin);
    const path = (p) => p.replaceAll('\\', '/').replace(/^([A-Za-z]):/, process.platform === 'win32' ? '/$1' : '$1:');
    for (const [name, text] of Object.entries({
        curl: `echo "  \\"head_sha\\": \\"$(cat '${path(dir)}/green')\\","`,
        runuser: 'shift 3; exec "$@"', // -u games --
        // the units that run are files in `active`
        systemctl: `if [ "$1" = is-active ]; then [ -f "${path(active)}/$3" ]; exit; fi
case "$1" in kill) echo "$@" >> '${path(log)}';; restart) : > "${path(active)}/$2"; echo "$@" >> '${path(log)}';; enable) echo "$@" >> '${path(log)}';; esac`,
        node: ':', // the builds: nothing new
        npm: ':',
    })) {
        writeFileSync(join(bin, name), '#!/bin/sh\n' + text + '\n');
        chmodSync(join(bin, name), 0o755);
    }
    writeFileSync(join(dir, 'update.sh'), script.replaceAll('\r', '').replace('DIR=/opt/card-games', "DIR='" + path(server) + "'").replace('GAMES="associations flight"', 'GAMES=""')
        .replace('STATE=/var/lib/card-platform', "STATE='" + path(etc) + "'").replace('ETC=/etc/card-games', "ETC='" + path(etc) + "'").replace('INSTANCES=/opt/card-instances', "INSTANCES='" + path(join(dir, 'instances')) + "'"));
    /** Publishes `files` and lets the server update; what was restarted. */
    const update = (files) => {
        writeFileSync(join(dir, 'green'), write(files));
        writeFileSync(log, '');
        const { status, stderr, stdout } = spawnSync(sh, ['-c', `PATH='${path(bin)}':$PATH; export PATH; sh '${path(join(dir, 'update.sh'))}'`], { encoding: 'utf8' });
        assert.equal(status, 0, stdout + stderr);
        assert.equal(git(server, 'rev-parse', 'HEAD'), git(origin, 'rev-parse', 'HEAD'), 'the server has the new commit');
        return readFileSync(log, 'utf8').trim();
    };
    const instance = (slot) => `enable --quiet card-instance@${slot}\nrestart card-instance@${slot}`;
    assert.equal(update({ 'app/src/game/chess/ChessGame.ts': '2' }), instance(92), 'the first one');
    // the platform from before the instances still has players: it starts anew when they are gone
    writeFileSync(join(active, 'card-platform'), '');
    assert.equal(update({ 'server/platform/auth.mjs': '1' }), 'kill --kill-whom=main --signal=USR2 card-platform');
    writeFileSync(join(etc, 'hub'), '1');
    for (const file of ['server/platform/policy.mjs', 'server/players/main.mjs', 'shared/siteRules.ts', 'app/src/game/chess/game.json'])
        assert.equal(update({ [file]: '2' }), 'restart card-platform', file);
    assert.equal(update({ 'app/src/game/chess/ChessGame.ts': '3' }), '', 'a file nothing here runs from');
    assert.equal(update({ 'server/platform/.build/tables.mjs': '2' }), instance(93), 'new rules of a game: beside the old one');
    assert.equal(readFileSync(join(dir, 'instances/92/bundles/tables.mjs'), 'utf8'), '1', 'whose files stay');
    assert.equal(readFileSync(join(dir, 'instances/93/bundles/tables.mjs'), 'utf8'), '2');
    assert.match(readFileSync(join(etc, 'slot-93.env'), 'utf8'), /^SLOT=93\nVERSION=[0-9a-f]{8}\nBUNDLES=bundles\nPUBLIC_URL=https:\/\/api\.gamuko\.com\/s93\/\n/);
    for (const n of [3, 4]) assert.equal(update({ 'server/platform/.build/tables.mjs': String(n) }), instance(91 + n));
    assert.equal(update({ 'server/platform/.build/tables.mjs': '5' }), '', 'every slot has players: it waits');
    rmSync(join(active, 'card-instance@92')); // the oldest one is empty
    assert.equal(update({ 'README.md': '1' }), instance(92));
    assert.equal(readFileSync(join(dir, 'instances/92/bundles/tables.mjs'), 'utf8'), '5');
});
