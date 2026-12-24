// Isolated development clusters. Never connects to an existing system service.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const bin = process.env.PG_BIN ?? (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/17/bin' : '');
const exe = (name) => join(bin, name + (process.platform === 'win32' ? '.exe' : ''));
const start = process.argv[2] === 'start';
if (!start && process.argv[2] !== 'stop') throw Error('Expected start or stop');
mkdirSync('.local', { recursive: true });
for (const [name, port] of [
    ['finance', 56431],
    ['casino', 56432],
]) {
    const dir = resolve('.local', name);
    const pw = dir + '.key';
    if (!existsSync(join(dir, 'PG_VERSION'))) {
        if (!start) continue;
        if (!existsSync(pw)) writeFileSync(pw, randomBytes(32).toString('hex'), { mode: 0o600, flag: 'wx' });
        execFileSync(exe('initdb'), ['-D', dir, '-U', 'owner', '--pwfile=' + pw, '--auth=scram-sha-256', '--encoding=UTF8', '--locale=C'], {
            stdio: 'inherit',
        });
    }
    const ctl = (...args) => execFileSync(exe('pg_ctl'), ['-D', dir, ...args], { stdio: 'inherit' });
    if (!start) {
        if (existsSync(join(dir, 'postmaster.pid'))) ctl('stop', '-m', 'fast', '-w');
        continue;
    }
    // Only the port: the folder of the system's sockets (Linux) belongs to its own PostgreSQL.
    const socket = process.platform === 'win32' ? '' : " -k ''";
    if (!existsSync(join(dir, 'postmaster.pid'))) ctl('start', '-l', dir + '.log', '-o', '-h 127.0.0.1 -p ' + port + socket, '-w');
    const config = { host: '127.0.0.1', port, user: 'owner', password: readFileSync(pw, 'utf8').trim(), database: 'postgres' };
    writeFileSync(dir + '.json', JSON.stringify(config), { mode: 0o600 });
}
