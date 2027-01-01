/**
 * After a deploy the code of the previous ones stays for a while: a page opened before it still loads parts on demand (the
 * next world, the chat), and their files have the old names. Takes them from the live site into the new build.
 *
 *   node app/scripts/keep-old.mjs <built site> <address of the live site>
 *
 * `assets/kept.json` of every build says what it has: `{ files: [its own], old: { file: when it was replaced } }`. A file
 * that cannot be taken is left out; this never stops a deploy.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

/** So long a game may stay open, and so much may be kept (the newest first). */
const KEEP_MS = 48 * 3600_000;
const LIMIT = 200 << 20;
const AT_ONCE = 16;

export async function keepOld(site, live, { now = Date.now(), keep = KEEP_MS, limit = LIMIT, get = fetch } = {}) {
    const folder = join(site, 'assets');
    const files = readdirSync(folder, { recursive: true }).map((name) => String(name).replaceAll('\\', '/')).filter((name) => /\.\w+$/.test(name) && name !== 'kept.json');
    const own = new Set(files);
    const old = {};
    try {
        const ask = async (name) => {
            const answer = await get(new URL('assets/' + name, live), { signal: AbortSignal.timeout(30_000) });
            if (!answer.ok) throw Error(`${name}: ${answer.status}`);
            return answer;
        };
        const last = await (await ask('kept.json?t=' + now)).json();
        const gone = new Map([...Object.entries(last.old ?? {}), ...(last.files ?? []).map((name) => [name, now])]);
        const wanted = [...gone].filter(([name, time]) => !own.has(name) && now - time < keep && /^[\w./-]+$/.test(name) && !name.includes('..')).sort((a, b) => b[1] - a[1]);
        let size = 0;
        const take = async () => {
            for (let next; size < limit && (next = wanted.shift()); ) {
                const [name, time] = next;
                try {
                    const data = Buffer.from(await (await ask(name)).arrayBuffer());
                    if ((size += data.length) > limit) return;
                    const path = join(folder, name);
                    mkdirSync(dirname(path), { recursive: true });
                    if (!existsSync(path)) writeFileSync(path, data);
                    old[name] = time;
                } catch (error) {
                    console.warn('– left out', error.message);
                }
            }
        };
        await Promise.all(Array.from({ length: AT_ONCE }, take));
        console.log(`✓ ${Object.keys(old).length} files of earlier deploys kept (${(size / 2 ** 20).toFixed(1)} MB)`);
    } catch (error) {
        console.warn('– no files of earlier deploys:', error.message);
    }
    writeFileSync(join(folder, 'kept.json'), JSON.stringify({ files, old }));
    return old;
}

if (basename(process.argv[1] ?? '') === 'keep-old.mjs') await keepOld(process.argv[2], process.argv[3]);
