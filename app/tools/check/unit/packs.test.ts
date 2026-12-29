/** Every asset pack on the disk is whole, every game finds its pack, its deck and its place in the lobby. */
import './dom';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { test } from 'node:test';
import { packFiles } from '../../../scripts/pack-files.mjs';
import { GAMES, gameInfo } from '../../../src/core/game/catalog';
import { GAME_ENTRIES } from '../../../src/core/game/entries.generated';
import { deckFaces, describeRole, faceOfRole, faceOrder, loadPackIndex, loadPackManifest, packTheme, type AssetPackManifest } from '../../../src/core/game/assetPacks';
import { belotColours, groupFor } from '../../../src/core/cardTable';
import { NO_PANORAMA } from '../../../src/core/belotEmerald/adventure';
import { ONLINE_GAMES } from '../../../src/onlinePlay';
import { REPO, requested } from './app';

const PACKS = join(REPO, 'app/public/asset-packs');
const index = await loadPackIndex();
const packs: AssetPackManifest[] = await Promise.all(index.packs.map((id) => loadPackManifest(id)));

/** What a file really is, from its first bytes. */
function kindOfFile(file: string): string {
    const head = readFileSync(file).subarray(0, 16);
    if (head.toString('latin1', 0, 4) === 'RIFF') return head.toString('latin1', 8, 12).trim().toLowerCase().replace('wave', 'wav');
    if (head[0] === 0x89 && head.toString('latin1', 1, 4) === 'PNG') return 'png';
    if (head[0] === 0xff && head[1] === 0xd8) return 'jpg';
    if (head.toString('latin1', 0, 4) === 'glTF') return 'glb';
    if (head.toString('latin1', 0, 4) === 'OggS') return 'ogg';
    if (head.toString('latin1', 0, 3) === 'ID3' || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0)) return 'mp3';
    if (head.toString('latin1', 4, 8) === 'ftyp') return 'mp4';
    return 'other';
}

test('index.json lists every pack folder that has a pack.json, once', () => {
    const folders = readdirSync(PACKS, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(PACKS, d.name, 'pack.json'))).map((d) => d.name);
    assert.deepEqual([...index.packs].sort(), folders.sort());
});

for (const pack of packs) {
    test(`pack ${pack.id}: every picture is there and is what its name says`, () => {
        assert.ok(index.packs.includes(pack.id), 'its id is its folder');
        assert.ok(pack.name && pack.description, 'has a name and a description');
        const wrong: string[] = [];
        const files = [...Object.values(pack.assets), ...Object.values(pack.extras).map((extra) => extra.file)];
        for (const file of files) {
            const path = normalize(join(PACKS, pack.id, file));
            const ext = file.split('.').pop()!.toLowerCase().replace('jpeg', 'jpg');
            if (!path.startsWith(normalize(PACKS))) wrong.push(`${file}: outside the packs`);
            else if (!existsSync(path)) wrong.push(`${file}: missing`);
            else if (['webp', 'png', 'jpg', 'glb', 'ogg', 'wav'].includes(ext) && kindOfFile(path) !== ext) wrong.push(`${file}: is ${kindOfFile(path)}`);
        }
        assert.deepEqual(wrong, []);
        for (const [key, value] of Object.entries(packTheme(pack))) assert.ok(typeof value === 'number' || !value.startsWith('#'), `theme ${key}: ${value}`);
    });
}

test('every game: its own id, a pack that exists, a deck its pack can draw, texts for people', () => {
    assert.equal(new Set(GAMES.map((g) => g.id)).size, GAMES.length);
    assert.deepEqual(Object.keys(GAME_ENTRIES).sort(), GAMES.map((g) => g.id).sort());
    const wrong: string[] = [];
    for (const game of GAMES) {
        const pack = packs.find((p) => p.id === game.defaultPack);
        if (game.defaultPack && !pack) wrong.push(`${game.id}: no pack ${game.defaultPack}`);
        if (!game.name.trim() || !game.tagline || !game.rules.length || game.rules.some((r) => !r.trim())) wrong.push(`${game.id}: a text is missing`);
        const deck = game.deck ? index.decks.find((d) => d.id === game.deck) : null;
        if (game.deck && !deck) wrong.push(`${game.id}: no deck ${game.deck}`);
        if (deck && pack && deckFaces(pack, deck).length !== deck.ranks.length * 4) wrong.push(`${game.id}: ${deckFaces(pack, deck).length} faces of ${deck.ranks.length * 4}`);
        // Belot is the table the others follow; it has its own colours (core/belotEmerald)
        if (game.id !== 'belot' && !groupFor(game.id)) wrong.push(`${game.id}: no palette of the table (core/cardTable.ts)`);
    }
    assert.deepEqual(wrong, []);
    assert.equal(gameInfo('chess')?.name, 'Шах');
    assert.equal(gameInfo('no-such-game'), null);
    assert.ok(ONLINE_GAMES.includes('chess'));
});

test('one colour for every game: „Оникс“ in the table, the menus and Belot; a game keeps its background and kind', () => {
    const colours = GAMES.filter((g) => g.id !== 'belot').map((g) => groupFor(g.id)!);
    for (const p of colours) assert.deepEqual([p.light, p.mid, p.dark, p.panel], [belotColours().light, belotColours().mid, belotColours().dark, belotColours().panel]);
    assert.equal(groupFor('chess')?.ownBackground, true);
    assert.equal(groupFor('santase')?.ownBackground, undefined);
    assert.ok(colours.every((p) => p.adventure)); // the look of the 3D adventures everywhere
    assert.equal(groupFor('savanna')?.pauses, true);
    assert.equal(groupFor('chess')?.pauses, undefined);
});

test('the build of one game takes its own files, the page`s and what game.json borrows, and nothing of the other games', () => {
    const { files, manifests } = packFiles({ id: 'kakuro', defaultPack: 'gold', packFiles: ['gold/games/sudoku/board'] }, PACKS);
    for (const file of ['emerald/players.webp', 'emerald/fonts/Lora_700Bold.woff', 'gold/games/sudoku/board@2x.webp']) assert.ok(files.includes(file), file);
    assert.ok(files.some((file) => file.startsWith('sfx/')));
    assert.deepEqual(files.filter((file) => /^gold\/games\/(?!kakuro\/|sudoku\/board)/.test(file)), []);
    assert.deepEqual(Object.keys(manifests).sort(), ['emerald', 'gold']);
    // its pack.json names exactly the pictures that are there, so a part never asks for one that is not
    const named = Object.entries(manifests).flatMap(([pack, { assets }]) => Object.values(assets).map((file) => `${pack}/${file}`));
    assert.deepEqual(named.filter((file) => !files.includes(file)), []);
    assert.ok(named.includes('gold/games/sudoku/board@2x.webp'));
    assert.throws(() => packFiles({ id: 'x', defaultPack: 'gold', packFiles: ['gold/games/sudoko/'] }, PACKS), /sudoko/);
    for (const { folder } of GAMES) packFiles(JSON.parse(readFileSync(join(REPO, 'app/src', folder, 'game.json'), 'utf8')), PACKS);
});

test('the lobby and the flags name only games and kinds that exist', () => {
    const lobby = JSON.parse(readFileSync(join(REPO, 'lobby/data/lobby.json'), 'utf8'));
    const flags = JSON.parse(readFileSync(join(REPO, 'shared/flags.json'), 'utf8'));
    const ids = new Set<string>(GAMES.map((g) => g.id));
    const kinds = new Set(lobby.categories.map((c: { id: string }) => c.id));
    const placed = lobby.categories.flatMap((c: { games?: { id: string }[] }) => (c.games ?? []).map((g) => g.id));
    assert.deepEqual(placed.filter((id: string) => !ids.has(id)), []);
    assert.deepEqual((lobby.spotlight?.games ?? []).filter((id: string) => !ids.has(id)), []);
    for (const [name, rule] of Object.entries<{ games?: object; categories?: object; groups?: object }>(flags.flags ?? {})) {
        assert.deepEqual(Object.keys(rule.games ?? {}).filter((id) => !ids.has(id)), [], `flag ${name}`);
        assert.deepEqual(Object.keys(rule.categories ?? {}).filter((id) => !kinds.has(id)), [], `flag ${name}`);
        assert.deepEqual(Object.keys(rule.groups ?? {}).filter((id) => !(id in flags.groups)), [], `flag ${name}`);
    }
});

test('roles in words, the order of the faces, colours of a theme', () => {
    assert.deepEqual(faceOfRole('card10H'), { rank: '10', suit: 'H' });
    assert.equal(faceOfRole('card1H'), null);
    assert.equal(describeRole(index, 'card10H'), 'Лице на карта 10♥');
    assert.equal(describeRole(index, 'pieceBN'), 'Фигура: черен кон');
    assert.equal(describeRole(index, 'nothing'), '');
    assert.deepEqual(['cardAS', 'card2C', 'card10C', 'cardKC'].sort((a, b) => faceOrder(a) - faceOrder(b)), ['card2C', 'card10C', 'cardKC', 'cardAS']);
    assert.deepEqual(packTheme({ theme: { accent: '#0a0b0c', font: 'Serif' } } as never), { accent: 0x0a0b0c, font: 'Serif' });
});

test('a pack is asked for once, its old name works, one that failed is asked for again', async () => {
    const asked = (id: string) => requested.filter((url) => url.includes(`${id}/pack.json`)).length;
    const before = asked('gold');
    assert.equal(await loadPackManifest('belot-gold'), await loadPackManifest('gold'));
    assert.equal(asked('gold'), before);
    await assert.rejects(loadPackManifest('no-such-pack'), /404/);
    await assert.rejects(loadPackManifest('no-such-pack'), /404/);
    assert.equal(asked('no-such-pack'), 2);
});

test('the menu of every game has its picture (small panorama), or the game is listed as one without', () => {
    const missing = GAMES.filter((g) => !NO_PANORAMA.includes(g.id) && !existsSync(join(REPO, `lobby/banners/small/${g.id}-panorama.webp`)));
    assert.deepEqual(missing.map((g) => g.id), []);
});

test('the 3D files of Super Rabbit: the addresses carry their real versions, every move of the rules has its clip', () => {
    const folder = join(PACKS, 'super-rabbit');
    const versions: Record<string, string> = JSON.parse(readFileSync(join(REPO, 'app/src/components/rabbit-models.json'), 'utf8'));
    assert.deepEqual(Object.keys(versions).sort(), readdirSync(folder).sort());
    for (const [name, version] of Object.entries(versions)) {
        assert.equal(createHash('sha256').update(readFileSync(join(folder, name))).digest('hex').slice(0, 8), version, `${name} changed: renew rabbit-models.json`);
    }
    const clips = (name: string): string[] => {
        const file = readFileSync(join(folder, name));
        return JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12))).animations.map((clip: { name: string }) => clip.name);
    };
    assert.deepEqual(clips('hero.glb').sort(), ['Running', 'climb', 'crawl', 'crouch', 'glide', 'hurt', 'idle', 'jump', 'punch', 'swim', 'swing']);
    for (const id of ['ember', 'moss', 'frost', 'shade', 'scarab']) {
        assert.deepEqual(clips(id + '.glb'), ['Patrol', 'Strike', 'Hover']);
        for (const suffix of ['', '-ledge', '-guard']) assert.ok(existsSync(join(PACKS, 'gold/games/super-rabbit', id + suffix + '.webp')));
    }
    assert.ok(existsSync(join(PACKS, 'gold/games/super-rabbit/energy-arc.webp')));
    assert.deepEqual([clips('ogre.glb'), clips('bat.glb')], [['Patrol', 'Strike'], ['Flight']]);
});
