/** The design document: what Martin changes is never lost – drafts, undo, saving over someone else's commit. */
import '@unit/dom';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, test } from 'node:test';
import { REPO } from '@unit/app';
import { DesignStore, deepMerge, merge } from '../src/model/DesignStore';
import { ConflictError, readFile, setToken, writeFile } from '../src/model/github';
import { emptyDoc, normalizeDoc, sceneFrameId, type DesignDoc } from '../src/model/types';
import { baseFrameId, entry } from '../src/library';

const API = 'https://api.github.com/repos/martinBrankov/Card-games/contents/';
/** The repo: path → text and version. `race` runs once just before a write (an agent commits meanwhile). */
let repo: Record<string, { text: string; sha: string }>;
let race: (() => void) | null;
let status: number | null;
let writes: { path: string; message: string; auth: string }[];
let site: DesignDoc | null;
const real = globalThis.fetch;
const base64 = (text: string) => Buffer.from(text, 'utf8').toString('base64');

beforeEach(() => {
    repo = {};
    race = status = site = null;
    writes = [];
    localStorage.clear();
    globalThis.fetch = (async (input: string, init: { method?: string; body?: string; headers?: Record<string, string> } = {}) => {
        const url = String(input);
        if (!url.startsWith(API)) return site ? Response.json(site) : new Response('', { status: 404 });
        if (status) return new Response('refused', { status });
        const path = url.slice(API.length).split('?')[0];
        if (init.method !== 'PUT') return repo[path] ? Response.json({ content: base64(repo[path].text).replace(/(.{60})/g, '$1\n'), sha: repo[path].sha }) : new Response('', { status: 404 });
        const act = race;
        race = null;
        act?.();
        const body = JSON.parse(init.body!) as { content: string; sha?: string; message: string };
        if ((repo[path]?.sha ?? undefined) !== body.sha) return new Response('sha does not match', { status: 409 });
        repo[path] = { text: Buffer.from(body.content, 'base64').toString('utf8'), sha: `sha${writes.length + 1}` };
        writes.push({ path, message: body.message, auth: init.headers!.Authorization });
        return Response.json({ content: { sha: repo[path].sha } });
    }) as never;
});
afterEach(() => (globalThis.fetch = real));

const DOC = 'design/data/design.json';
const saved = () => normalizeDoc(JSON.parse(repo[DOC].text));
const put = (doc: DesignDoc, sha: string) => (repo[DOC] = { text: JSON.stringify(doc), sha });
async function loaded(): Promise<DesignStore> {
    const store = new DesignStore();
    await store.load();
    return store;
}
const comment = (text: string) => ({ frame: 'games/chess', target: null, targetLabel: '', x: 1.234, y: 5, text, author: 'Мартин' }) as never;

test('any file is read as a document, missing pieces are filled', () => {
    for (const wrong of [null, 5, 'x', [], {}, { frames: 3, comments: 'no', scenes: null, changes: undefined }]) assert.deepEqual({ ...normalizeDoc(wrong), updatedAt: '' }, { ...emptyDoc(), updatedAt: '' });
    assert.deepEqual(normalizeDoc({ comments: [{ id: 'a' }] }).comments[0].replies, []);
});

test('the document of the repo is valid: every comment and change is on a frame that exists', () => {
    const doc = normalizeDoc(JSON.parse(readFileSync(`${REPO}/${DOC}`, 'utf8')));
    const open = doc.comments.filter((c) => c.status === 'open').map((c) => c.frame);
    const lost = [...open, ...Object.keys(doc.changes)].filter((frame) => !entry(baseFrameId(frame)));
    assert.deepEqual(lost, []);
    for (const scene of doc.scenes) assert.doesNotThrow(() => readFileSync(`${REPO}/design/data/${scene.image}`), scene.id);
});

test('undo and redo go through moves, settings and comments, and a new change forgets the redo', async () => {
    const store = await loaded();
    store.setFrame('games/chess', { x: 10.6, y: 20 });
    store.changeConfig('games/chess', 'Button[0]', 'Нова игра', { texts: { label: 'А' }, width: 100 });
    store.changeConfig('games/chess', 'Button[0]', 'Нова игра', { texts: { note: 'Б' } });
    store.changePosition('games/chess', 'Button[0]', 'Нова игра', { x: 1.26, y: 2, fromX: 0, fromY: 0 });
    store.changePosition('games/chess', 'Button[0]', 'Нова игра', { x: 5, y: 6, fromX: 1.26, fromY: 2 });
    const change = store.partChange('games/chess', 'Button[0]')!;
    assert.deepEqual(change.config, { texts: { label: 'А', note: 'Б' }, width: 100 });
    assert.deepEqual(change.position, { x: 5, y: 6, fromX: 0, fromY: 0 }, 'keeps where the code puts it');
    assert.deepEqual(store.current.frames['games/chess'], { x: 11, y: 20 });
    for (let i = 0; i < 5; i++) assert.ok(store.undo());
    assert.ok(!store.undo() && !store.isDirty);
    assert.equal(store.partChange('games/chess', 'Button[0]'), null);
    for (let i = 0; i < 5; i++) assert.ok(store.redo());
    assert.deepEqual(store.partChange('games/chess', 'Button[0]')!.position, change.position);
    store.undo();
    store.resetPart('games/chess', 'Button[0]');
    assert.ok(!store.canRedo);
    assert.deepEqual(store.current.changes, {}, 'no empty frames are kept');
});

test('comments: rounded, answered, closed, deleted; one that is gone is ignored', async () => {
    const store = await loaded();
    const c = store.addComment(comment('По-голямо'));
    assert.equal(c.x, 1.2);
    store.reply(c.id, { author: 'агент', text: 'Готово' } as never);
    store.updateComment(c.id, { status: 'done' });
    assert.equal(store.comments('games/chess')[0].replies.length, 1);
    assert.equal(store.comments('games/belot').length, 0);
    store.deleteComment(c.id);
    store.reply(c.id, { author: 'x', text: 'y' } as never);
    store.updateComment(c.id, { status: 'open' });
    assert.equal(store.comment(c.id), null);
});

test('an unsaved draft survives closing the page, on top of what changed in the repo meanwhile', async () => {
    const first = await loaded();
    first.addComment(comment('чернова'));
    const other = emptyDoc();
    other.comments.push({ id: 'agent', status: 'open', frame: 'games/belot', text: 'от друг', replies: [] } as never);
    site = other;
    const store = await loaded();
    assert.deepEqual(store.current.comments.map((c) => c.text).sort(), ['от друг', 'чернова']);
    assert.ok(store.isDirty);
    store.discard();
    assert.deepEqual(store.current.comments.map((c) => c.text), ['от друг']);
    assert.ok(!(await loaded()).isDirty);
    localStorage.setItem('design.draft.2', '{broken');
    assert.ok(!(await loaded()).isDirty);
});

test('saving over a commit made meanwhile keeps both', async () => {
    setToken(' token ');
    const start = emptyDoc();
    start.comments.push({ id: 'a', status: 'open', frame: 'games/chess', text: 'А', replies: [] } as never);
    put(start, 'v1');
    const store = await loaded();
    assert.equal(store.source, 'github');
    store.addComment(comment('ново от мен'));
    race = () => {
        const theirs = structuredClone(start);
        theirs.comments[0].status = 'done';
        theirs.comments[0].replies.push({ author: 'агент', text: 'Готово', at: '' } as never);
        put(theirs, 'v2');
    };
    await store.save(store.summary());
    assert.deepEqual(saved().comments.map((c) => [c.text, c.status, c.replies.length]), [['А', 'done', 1], ['ново от мен', 'open', 0]]);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].auth, 'Bearer token');
    assert.match(writes[0].message, /1 comment/);
    assert.ok(!store.isDirty);
    assert.equal(localStorage.getItem('design.draft.2'), null);
});

test('a failed save says why and keeps the edits', async () => {
    const store = await loaded();
    store.addComment(comment('важно'));
    await assert.rejects(store.save('x'), /токен/i);
    setToken('t');
    for (const [code, words] of [[401, /401/], [403, /достъп/], [500, /500/]] as const) {
        status = code;
        await assert.rejects(store.save('x'), words);
        assert.ok(store.isDirty);
    }
    status = null;
    assert.deepEqual((await loaded()).current.comments.map((c) => c.text), ['важно']);
});

test('a paused moment is saved as a picture file, and goes with its comments and changes', async () => {
    setToken('t');
    const store = await loaded();
    const scene = store.addScene('games/chess', 'Шах', { value: 'play', tags: [] }, `data:image/webp;base64,${base64('picture')}`);
    const frame = sceneFrameId(scene);
    assert.equal(scene.name, 'Шах · сцена 1');
    store.addComment({ ...(comment('тук') as object), frame } as never);
    store.changeConfig(frame, 'Button[0]', 'x', { width: 1 });
    await store.save('scene');
    assert.equal(repo[`design/data/scenes/${scene.id}.webp`].text, 'picture');
    assert.deepEqual([saved().scenes[0].image, saved().scenes[0].imageData], [`scenes/${scene.id}.webp`, undefined]);
    store.deleteScene(scene.id);
    assert.deepEqual([store.current.scenes, store.current.comments, store.current.changes], [[], [], {}]);
});

test('merge: mine where I changed it, theirs elsewhere, a deletion on one side stays a deletion', () => {
    const doc = (changes: DesignDoc['changes'], frames: DesignDoc['frames'] = {}): DesignDoc => ({ ...emptyDoc(), changes, frames });
    const part = (width: number) => ({ label: 'x', updatedAt: '', config: { width } });
    const base = doc({ f: { a: part(1), b: part(1), c: part(1) } }, { f: { x: 1, y: 1 } });
    const mine = doc({ f: { a: part(2), b: part(1) } }, { f: { x: 1, y: 1 } });
    const theirs = doc({ f: { a: part(3), b: part(4), c: part(1) }, g: { d: part(5) } });
    assert.deepEqual(merge(base, mine, theirs).changes, { f: { a: part(2), b: part(4) }, g: { d: part(5) } });
    assert.deepEqual(merge(base, mine, theirs).frames, {});
    assert.deepEqual(deepMerge({ a: { b: 1, c: [1, 2] } }, { a: { c: [3] } }), { a: { b: 1, c: [3] } });
});

test('GitHub: Bulgarian text there and back, a missing file, a conflict', async () => {
    assert.equal(await readFile('t', 'none.json'), null);
    await writeFile('t', 'Белот ♥ 🂡', null, 'm', 'a.json');
    assert.equal((await readFile('t', 'a.json'))?.text, 'Белот ♥ 🂡');
    await assert.rejects(writeFile('t', 'x', 'old', 'm', 'a.json'), ConflictError);
});
