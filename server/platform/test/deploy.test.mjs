// server/deploy/update.sh starts a service anew and a new instance only when a file they run from changed: the lists must be whole,
// and a real run must notice the change.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { engineRegistry, processes } from '../games.mjs';
import { BACKOFFICE_CSP } from '../../gateway/backoffice-files.mjs';
import { filesOf, imports } from '../parts.mjs';
import { environments, PARTS, passing } from '../services.mjs';
import { folder } from './service.mjs';

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const script = readFileSync(resolve(REPO, 'server/deploy/update.sh'), 'utf8');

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

test('a service starts anew only for its own files: a change in one of them leaves the others alone', () => {
    const files = Object.fromEntries(Object.keys(PARTS).map((name) => [name, filesOf(name)]));
    const whose = (file) => Object.keys(files).filter((name) => files[name].includes(file));
    for (const name of Object.keys(PARTS).filter((n) => n !== 'bots')) assert.deepEqual(whose('server/' + name + '/main.mjs'), [name]);
    assert.deepEqual(whose('server/platform/.build/bots.mjs').length, existsSync(resolve(REPO, 'server/platform/.build/bots.mjs')) ? 1 : 0);
    assert.deepEqual(whose('server/platform/http.mjs').length, Object.keys(PARTS).length - 1, 'what they share is everybody`s (the bots have it in their bundle)');
    assert.deepEqual(whose('shared/siteRules.ts'), ['settings']);
    assert.deepEqual(whose('app/src/game/chess/game.json'), ['settings', 'friends']);
    assert.deepEqual(whose('app/src/game/chess/ChessGame.ts'), []);
    for (const { reads } of Object.values(PARTS)) for (const pattern of reads) assert.ok(globSync(pattern, { cwd: REPO }).length, pattern);
});

test('every service has a port and a folder of its own, and hears only of those it asks', () => {
    const keys = Object.fromEntries(['admin', ...Object.keys(passing())].map((name) => [name, name.repeat(10)]));
    const all = environments({ base: 9120, games: Object.keys(engineRegistry), keys, state: '/state' });
    assert.deepEqual(Object.keys(all).sort(), Object.keys(PARTS).sort());
    const ports = Object.values(PARTS).map((part) => part.port);
    const games = processes(Object.keys(engineRegistry)).map((p) => p.port);
    assert.equal(new Set([...ports, ...games]).size, ports.length + games.length);
    const holders = (key) => Object.keys(all).filter((name) => Object.values(all[name]).includes(key)).sort();
    assert.deepEqual(holders(keys.admin), ['settings']);
    assert.deepEqual(holders(keys.local), ['dispatcher']);
    assert.deepEqual(holders(keys.playersAdmin), ['bots', 'players']);
    const databases = Object.values(all).flatMap((env) => Object.entries(env).filter(([name]) => name.endsWith('_DB')).map(([, file]) => file));
    assert.equal(new Set(databases).size, databases.length, 'no file belongs to two');
    assert.equal(all.friends.FRIENDS_DB, '/state/networks.sqlite.social.sqlite', 'where the friends of the live server are');
});

test('the backoffice on admin.gamuko.com has the content policy of our own server, and nobody can frame it', () => {
    const { headers } = JSON.parse(readFileSync(resolve(REPO, 'vercel.json'), 'utf8'));
    const page = Object.fromEntries(headers.filter((h) => new RegExp('^' + h.source + '$').test('/lobby/backoffice/')).flatMap((h) => h.headers.map((x) => [x.key, x.value])));
    assert.deepEqual(page, { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Content-Security-Policy': BACKOFFICE_CSP });
});

// The script itself, on a pretended server: a clone of a small repository, and commands that only note what they were asked.
const sh = process.platform === 'win32' ? ['C:/Program Files/Git/bin/sh.exe'].find(existsSync) : '/bin/sh';
test('update.sh: a service starts anew when one of its files changed, the others go on; the games get a new instance in a free slot beside the one that runs', { skip: sh ? false : 'no sh' }, (t) => {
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
    write({ 'server/settings/main.mjs': '1', 'server/players/main.mjs': '1', 'server/platform/package-lock.json': '1', 'app/src/game/chess/ChessGame.ts': '1', 'server/platform/instance.mjs': '1', 'server/platform/games.mjs': '1', 'server/platform/http.mjs': '1', 'server/platform/.build/tables.mjs': '1', '.gitignore': 'node_modules\n' });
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
        // the builds: nothing new; the services: two, each of one file
        node: `case "$1" in */parts.mjs) cd '${path(server)}/server'; for name in settings players; do echo "$name $(sha256sum < $name/main.mjs | cut -c1-64)"; done;; esac`,
        npm: ':',
    })) {
        writeFileSync(join(bin, name), '#!/bin/sh\n' + text + '\n');
        chmodSync(join(bin, name), 0o755);
    }
    writeFileSync(join(dir, 'update.sh'), script.replaceAll('\r', '').replace('DIR=/opt/card-games', "DIR='" + path(server) + "'").replace('GAMES="associations flight"', 'GAMES=""')
        .replace('UNIT=/etc/systemd/system/card-service@.service', "UNIT='" + path(join(etc, 'unit')) + "'").replace('ETC=/etc/card-games', "ETC='" + path(etc) + "'").replace('INSTANCES=/opt/card-instances', "INSTANCES='" + path(join(dir, 'instances')) + "'"));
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
    const again = (name) => `enable --quiet card-service@${name}\nrestart card-service@${name}`;
    assert.equal(update({ 'app/src/game/chess/ChessGame.ts': '2' }), [again('settings'), again('players'), instance(92)].join('\n'), 'the first time all of them');
    for (const name of ['settings', 'players']) assert.equal(update({ ['server/' + name + '/main.mjs']: '2' }), again(name), 'only ' + name);
    writeFileSync(join(etc, 'unit'), 'another');
    assert.equal(update({ 'README.md': '0' }), [again('settings'), again('players')].join('\n'), 'another unit');
    rmSync(join(active, 'card-service@players'));
    assert.equal(update({ 'README.md': '00' }), again('players'), 'one that does not run');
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
