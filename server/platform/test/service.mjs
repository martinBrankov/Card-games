// Helpers of the tests: a real service of the platform started as its own process on a free port, and a pretended one
// for the services it calls.
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { engineRegistry } from '../games.mjs';

export const PLATFORM = fileURLToPath(new URL('../', import.meta.url));
export const key = (letter) => letter.repeat(40);
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Waits until `ready()`: a machine under load needs longer than any fixed time. After `ms` the test goes on and its assert says what is missing. */
export async function until(ready, ms = 10_000) {
    const end = Date.now() + ms;
    while (!ready() && Date.now() < end) await sleep(10);
}

function remove(dir) {
    try {
        rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    } catch {
        // Windows may still hold a database file: the system empties its own temporary folder
    }
}

/** A folder that is gone after the test. */
export function folder(t) {
    const dir = mkdtempSync(join(tmpdir(), 'platform-test-'));
    t.after(() => remove(dir));
    return dir;
}

/** The bundle of a game server or of the bots (they come with chess), built from the code as it is now; for `service`. `games`: of a process with many. */
export function bundle(t, id, games = [id === 'bots' ? 'chess' : id]) {
    const out = '.build/test-' + process.pid; // the test files run side by side
    execFileSync(process.execPath, ['build.mjs', '--no-site', ...games], { cwd: PLATFORM, env: { ...process.env, BUILD_OUT: out } });
    t.after(() => remove(join(PLATFORM, out)));
    return out + '/' + (engineRegistry[id]?.process ?? id) + '.mjs';
}

/**
 * The gateway with the settings, the friends and – with FLEET_DB – the dispatcher behind it, each in its own process.
 * `env` is for all of them. What comes back asks the gateway; `.settings` and `.friends` ask those.
 */
export async function hub(t, env) {
    const names = ['settings', 'friends', ...(env.FLEET_DB ? ['dispatcher'] : []), 'gateway'];
    const ports = {};
    for (const name of names) ports[name.toUpperCase() + '_PORT'] = name === 'gateway' && env.GATEWAY_PORT ? env.GATEWAY_PORT : await freePort();
    const all = { ...env, ...ports };
    const started = {};
    for (const name of names) started[name] = await service(t, '../' + name + '/main.mjs', ports[name.toUpperCase() + '_PORT'], all);
    return Object.assign(started.gateway, started, { ports });
}

/** A free port of this computer. */
export async function freePort() {
    const server = createServer().listen(0, '127.0.0.1');
    await new Promise((done) => server.once('listening', done));
    const { port } = server.address();
    await new Promise((done) => server.close(done));
    return port;
}

/** Pretends to be a service: `answer(path, body)` gives the reply, `{ status }` refuses. Keeps what was asked in `asked`. */
export async function fake(t, answer) {
    const asked = [];
    const server = createServer(async (req, res) => {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        const body = raw ? JSON.parse(raw) : {};
        asked.push({ path: req.url, body, key: req.headers.authorization });
        const result = await answer(req.url, body);
        const refused = Number.isInteger(result?.status);
        res.writeHead(refused ? result.status : 200).end(JSON.stringify(result ?? {}));
    }).listen(0, '127.0.0.1');
    await new Promise((done) => server.once('listening', done));
    t.after(() => (server.closeAllConnections(), server.close()));
    return { port: server.address().port, asked };
}

/** Starts `file` (relative to server/platform) with `env` and waits until it listens on `port`. */
export async function service(t, file, port, env) {
    const child = spawn(process.execPath, [file], { cwd: PLATFORM, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] });
    let errors = '';
    child.stderr.on('data', (chunk) => (errors += chunk));
    t.after(async () => {
        const gone = new Promise((done) => child.once('exit', done));
        if (child.exitCode === null && child.kill()) await gone;
    });
    await new Promise((ready, failed) => {
        child.stdout.on('data', (chunk) => String(chunk).includes('Ready') && ready());
        child.once('exit', (code) => failed(Error(file + ' ended with ' + code + ': ' + errors)));
    });
    /** POST (or `method`) `path`: `{ status, body }`. */
    const ask = async (path, auth, body, method = 'POST') => {
        const res = await fetch('http://127.0.0.1:' + port + path, {
            method,
            headers: { ...(auth ? { authorization: 'Bearer ' + auth } : {}), 'content-type': 'application/json' },
            ...(method === 'GET' ? {} : { body: JSON.stringify(body ?? {}) }),
        });
        return { status: res.status, body: await res.json().catch(() => null) };
    };
    return Object.assign(ask, { child });
}
