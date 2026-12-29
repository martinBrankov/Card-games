/** Texts stay sharp when a game scales its parts to the screen, and a slow phone draws fewer pixels. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Container, Text } from 'pixi.js';
import { FrameWatch, sharpenTexts } from '../../../src/core/sharpness';

function scene(scale: number, inner = 1) {
    const root = new Container();
    const part = root.addChild(new Container());
    const text = part.addChild(new Text({ text: 'Белот', style: { fontSize: 20 } }));
    part.scale.set(scale);
    text.scale.set(inner);
    return { root, part, text };
}

test('a text in an enlarged part is drawn with the pixels it is shown with', () => {
    const { root, text } = scene(1.5, 1.2);
    sharpenTexts(root, 2);
    assert.ok(text.resolution >= 1.5 * 1.2 * 2, `resolution ${text.resolution}`);
    assert.ok(text.resolution < 1.5 * 1.2 * 2 + 0.25);
});

test('a text that is not enlarged keeps the density of the renderer', () => {
    const { root, text } = scene(0.97);
    sharpenTexts(root, 2);
    assert.equal(text.resolution, null);
});

test('a text stays sharp when its part shrinks again, a hidden one waits', () => {
    const { root, part, text } = scene(2);
    part.visible = false;
    sharpenTexts(root, 2);
    assert.equal(text.resolution, null);
    part.visible = true;
    sharpenTexts(root, 2);
    assert.equal(text.resolution, 4);
    part.scale.set(1);
    sharpenTexts(root, 2);
    assert.equal(text.resolution, 4);
});

test('only a device that stays slow is slow', () => {
    const run = (watch: FrameWatch, ms: number, frames: number) => Array.from({ length: frames }, () => watch.add(ms)).some(Boolean);
    assert.equal(run(new FrameWatch(), 16.7, 1000), false);
    assert.equal(run(new FrameWatch(), 40, 180), true);
    const loading = new FrameWatch();
    assert.equal(run(loading, 60, 120) || run(loading, 16.7, 600), false);
});
