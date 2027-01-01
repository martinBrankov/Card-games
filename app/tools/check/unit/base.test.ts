/** The small pure pieces everything is built from: signals, settings, colours, layout, text filters, tweens, decks. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Container } from 'pixi.js';
import { DECK_RANKS, deckCards, shuffle } from '../../../src/components/base/decks';
import { hintAlpha } from '../../../src/components/base/hintTiming';
import { changesNothing } from '../../../src/elements/base/config';
import { SignalBus, anchor, charLength, filterText, grid, isCharAllowed, mergeConfig, mixColor, normalizeChar, stack, tween } from '../../../src/elements';
import { seeded } from './tap';

const box = (layoutWidth: number, layoutHeight: number) => Object.assign(new Container(), { layoutWidth, layoutHeight });

test('SignalBus: typed signals, addresses, nothing after close', () => {
    const bus = new SignalBus<{ press: void; label: string }>();
    const got: unknown[] = [];
    bus.on('label').subscribe((text) => got.push(text));
    bus.on('press').subscribe((p) => got.push(['press', p]));
    bus.to('b1').subscribe((s) => got.push(['to b1', s.type]));
    bus.emit('label', 'Играй');
    bus.emit('press');
    bus.send({ type: 'open', payload: null, target: 'b1' });
    bus.send({ type: 'open', payload: null, target: 'b2' });
    assert.deepEqual(got, ['Играй', ['press', undefined], ['to b1', 'open']]);
    bus.close();
    bus.emit('label', 'късно');
    assert.equal(got.length, 3);
});

test('configure draws again only when a value changes', () => {
    const list = [1];
    const base = { texts: { text: 'А', note: '' }, width: 10, list, picture: null as object | null };
    assert.ok(changesNothing(base, { texts: { text: 'А' } }));
    assert.ok(changesNothing(base, { width: 10, picture: null, texts: undefined }));
    assert.ok(!changesNothing(base, { texts: { text: 'Б' } }));
    assert.ok(!changesNothing(base, { width: 11, texts: { text: 'А' } }));
    assert.ok(!changesNothing(base, { list }), 'an array may have been changed in place');
    assert.ok(!changesNothing(base, { texts: base.texts }), 'so may the same object');
    assert.ok(!changesNothing(base, {}), 'an empty patch asks for a new drawing');
});

test('mergeConfig: objects merge deeply, arrays and instances replace, undefined keeps, the defaults stay as they were', () => {
    const texture = new Container();
    const defaults = { texts: { title: 'A', note: 'B' }, sizes: [1, 2], picture: null as Container | null, width: 10 };
    const merged = mergeConfig(defaults, { texts: { title: 'C' }, sizes: [3], picture: texture, width: undefined } as never);
    assert.deepEqual(merged.texts, { title: 'C', note: 'B' });
    assert.deepEqual(merged.sizes, [3]);
    assert.equal(merged.picture, texture);
    assert.equal(merged.width, 10);
    assert.deepEqual(defaults, { texts: { title: 'A', note: 'B' }, sizes: [1, 2], picture: null, width: 10 });
    assert.equal(mergeConfig(defaults, undefined), defaults);
});

test('mixColor: both ends and the middle of each channel', () => {
    assert.equal(mixColor(0x102030, 0xffffff, 0), 0x102030);
    assert.equal(mixColor(0x102030, 0xffffff, 1), 0xffffff);
    assert.equal(mixColor(0x000000, 0x804020, 0.5), 0x402010);
});

test('stack, grid and anchor put parts by their layout size', () => {
    const [a, b, c] = [box(100, 40), box(60, 20), box(80, 30)];
    assert.deepEqual(stack([a, 5, b, c], { gap: 10, align: 'center' }), { width: 100, height: 115 });
    assert.deepEqual([a, b, c].map((v) => [v.x, v.y]), [[0, 0], [20, 55], [10, 85]]);
    assert.deepEqual(stack([a, b], { direction: 'horizontal', gap: 10, align: 'end' }), { width: 170, height: 40 });
    assert.deepEqual([b.x, b.y], [110, 20]);
    assert.deepEqual(stack([]), { width: 0, height: 0 });
    assert.deepEqual(grid([a, b, c], { columns: 2, gap: 10 }), { width: 210, height: 90 });
    assert.deepEqual([b.x, b.y, c.x, c.y], [130, 10, 10, 55]);
    anchor(a, 400, 800, { x: 0.5, y: 1, offsetY: -20 });
    assert.deepEqual([a.x, a.y], [150, 740]);
});

test('charsets: Cyrillic letters, digits, a pattern with a case correction, emoji as one character', () => {
    assert.ok(isCharAllowed('ж', 'letters') && !isCharAllowed('7', 'letters') && !isCharAllowed(' ', 'letters'));
    assert.ok(isCharAllowed('7', 'digits') && !isCharAllowed('٣', 'digits'));
    assert.ok(!isCharAllowed('\n', 'all') && !isCharAllowed('', 'all') && isCharAllowed(' ', 'all'));
    assert.equal(normalizeChar('a', /[A-Z]/), 'A');
    assert.equal(normalizeChar('я', /[A-Z]/), null);
    assert.deepEqual(filterText('аб-12', 'letters'), { kept: 'аб', rejected: 3 });
    const sticky = /[A-Z]/g; // a global pattern keeps its place between calls
    assert.ok(isCharAllowed('A', sticky) && isCharAllowed('B', sticky));
    assert.equal(charLength('ж🂡'), 2);
});

test('tween: reaches its end, stops with its part, and a destroyed part cannot be moved', async () => {
    const part = new Container();
    await tween(part, { x: 50, alpha: 0 }, 30).done;
    assert.deepEqual([part.x, part.alpha], [50, 0]);
    const running = tween(part, { x: 1000 }, 10_000);
    part.destroy();
    await running.done;
    // the next step of a chain of moves, after the game was closed (Бутни сандъците: the worker walking)
    await tween(part, { x: 1, y: 1 }, 30).done;
    await tween(part.scale, { x: 1 }, 30).done; // a destroyed part has no scale
});

test('decks: 52, 32 and 24 different cards; shuffle keeps them all and leaves the original', () => {
    const code = (c: { rank: string; suit: string }) => c.rank + c.suit;
    for (const [kind, size] of [['full', 52], ['7-A', 32], ['9-A', 24]] as const) {
        const cards = deckCards(kind);
        assert.equal(new Set(cards.map(code)).size, size);
        assert.equal(size, DECK_RANKS[kind].length * 4);
        const before = cards.map(code).join();
        const mixed = shuffle(cards, seeded(5));
        assert.notEqual(mixed.map(code).join(), before);
        assert.equal(cards.map(code).join(), before);
        assert.deepEqual(mixed.map(code).sort(), cards.map(code).sort());
    }
    assert.deepEqual(shuffle([]), []);
    // every place is as likely for the first card
    const seen = [0, 0, 0, 0];
    const random = seeded(9);
    for (let i = 0; i < 8000; i++) seen[shuffle([0, 1, 2, 3], random).indexOf(0)]++;
    assert.ok(seen.every((n) => Math.abs(n - 2000) < 200), seen.join());
});

test('help lines fade in, stay and fade out', () => {
    assert.equal(hintAlpha(0), 0);
    assert.equal(hintAlpha(1000), 1);
    assert.ok(hintAlpha(5000) > 0 && hintAlpha(5000) < 1);
    assert.equal(hintAlpha(6000), 0);
});
