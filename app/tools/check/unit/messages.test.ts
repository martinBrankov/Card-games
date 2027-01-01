/** The message field: a notice of the page in the place of the game's own text; tiles and their rings. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Container } from 'pixi.js';
import { DominoHand, TextPlate } from '../../../src/components';
import { messagePlate } from '../../../src/game/base/messages';
import { wayOn } from '../../../src/game/puzzle-kit/deadEnd';
import { sleep } from './app';

const words = (node: Container): string[] => [...('text' in node && typeof node.text === 'string' ? [node.text] : []), ...node.children.flatMap((c) => words(c as Container))];

test('a notice stands instead of the text and gives it back, also a text that changed meanwhile', () => {
    const plate = new TextPlate(messagePlate(0xffd36a)).asHint(false);
    assert.equal(plate.speaks, true);
    plate.commands.emit('setText', 'Твой ход');
    plate.commands.emit('setNotice', { text: 'Връзката прекъсна', tone: 'error' });
    plate.commands.emit('setText', 'Ход на Ани');
    assert.deepEqual(words(plate).filter(Boolean), ['Връзката прекъсна']);
    plate.commands.emit('setNotice', null);
    assert.deepEqual(words(plate).filter(Boolean), ['Ход на Ани']);
    assert.equal(new TextPlate({ width: 100 }).speaks, false);
});

test('a domino that can be played is lit, lifted and ringed even when it has just come', async () => {
    const hand = new DominoHand({});
    hand.commands.emit('setPlayable', []);
    hand.commands.emit('setTiles', [{ id: 'a', a: 5, b: 6 }, { id: 'b', a: 2, b: 0 }]);
    hand.commands.emit('setPlayable', ['a']);
    await sleep(500);
    const [a, b] = hand.getChildByLabel('tiles')!.children;
    assert.equal(a.alpha, 1);
    assert.equal(b.alpha, 0.5);
    assert.ok(a.y < b.y);
    assert.ok(a.getChildByLabel('ring') && !b.getChildByLabel('ring'));
});

test('a way on: the first step of it, dead, or not known', () => {
    const ways = { moves: (n: number) => [n - 1, n + 1].filter((to) => to >= 0 && to <= 5).map((to) => ({ move: to, table: to })), key: String };
    assert.deepEqual(wayOn(2, { ...ways, gains: (n) => n === 5 }, 100), { move: 3 });
    assert.equal(wayOn(2, { ...ways, gains: () => false }, 100), 'dead');
    assert.equal(wayOn(2, { ...ways, gains: () => false }, 3), null);
});
