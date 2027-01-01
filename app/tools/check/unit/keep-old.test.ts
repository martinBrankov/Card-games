import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { keepOld } from '../../../scripts/keep-old.mjs';

test('the files of earlier deploys stay for the games that are open', async () => {
    const root = mkdtempSync(join(tmpdir(), 'kept-'));
    /** A deploy with these files; the site before it answers. */
    let live = '';
    const get = (async (url: URL) => {
        const path = join(live, url.pathname);
        try {
            return new Response(readFileSync(path, 'utf8'));
        } catch {
            return new Response('', { status: 404 });
        }
    }) as never;
    const deploy = async (name: string, files: string[], now: number, limit?: number) => {
        const site = join(root, name);
        mkdirSync(join(site, 'assets'), { recursive: true });
        for (const file of files) writeFileSync(join(site, 'assets', file), `${file} of ${name}`);
        await keepOld(site, 'https://test.local/', { now, keep: 100, get, ...(limit && { limit }) });
        live = site;
        return readdirSync(join(site, 'assets')).filter((f) => f !== 'kept.json').sort();
    };
    assert.deepEqual(await deploy('a', ['one-1.js', 'same.js'], 0), ['one-1.js', 'same.js'], 'nothing before it');
    assert.deepEqual(await deploy('b', ['one-2.js', 'same.js'], 10), ['one-1.js', 'one-2.js', 'same.js']);
    assert.equal(readFileSync(join(live, 'assets/same.js'), 'utf8'), 'same.js of b');
    assert.deepEqual(await deploy('c', ['one-3.js', 'same.js'], 60), ['one-1.js', 'one-2.js', 'one-3.js', 'same.js']);
    assert.deepEqual(await deploy('d', ['one-4.js', 'same.js'], 120), ['one-2.js', 'one-3.js', 'one-4.js', 'same.js'], 'the first one is gone for too long');
    assert.deepEqual(await deploy('e', ['one-5.js', 'same.js'], 121, 5), ['one-5.js', 'same.js'], 'no more than the limit');
    rmSync(root, { recursive: true });
});
