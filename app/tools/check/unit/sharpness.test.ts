/** Texts stay sharp when a game scales its parts to the screen, and a slow phone draws fewer pixels. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Container, roundPixelsBitGl, Text } from 'pixi.js';
import { FrameWatch, sharpenTexts, steadyRounding } from '../../../src/core/sharpness';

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

test('once its part stands still, a text has exactly the pixels it covers', () => {
    for (const scale of [0.97, 1, 1.14, 2]) {
        const { root, part, text } = scene(scale);
        for (let i = 0; i < 3; i++) sharpenTexts(root, 2);
        assert.ok(Math.abs((text.resolution ?? 2) - scale * 2) < 0.001, `scale ${scale}: ${text.resolution}`);
        part.scale.set(scale * 0.5); // shrinking: nothing until it stops
        sharpenTexts(root, 2);
        assert.ok(Math.abs((text.resolution ?? 2) - scale * 2) < 0.001);
    }
});

test('a hidden text waits', () => {
    const { root, part, text } = scene(2);
    part.visible = false;
    sharpenTexts(root, 2);
    assert.equal(text.resolution, null);
});

test('a straight text is drawn on whole pixels, a tilted one is not', () => {
    const { root, part, text } = scene(1);
    sharpenTexts(root, 1);
    assert.equal(text.roundPixels, true);
    text.didViewUpdate = false; // drawn: only a change draws it again
    sharpenTexts(root, 1);
    assert.equal(text.didViewUpdate, false);
    part.rotation = 0.2;
    sharpenTexts(root, 1);
    assert.equal(text.roundPixels, false);
    assert.equal(text.didViewUpdate, true);
});

test('the rounding of Pixi is moved off the half pixel', () => {
    steadyRounding();
    assert.match(roundPixelsBitGl.vertex.header, /\+ 0\.49\)/);
});

test('only a device that stays slow is slow', () => {
    const run = (watch: FrameWatch, ms: number, frames: number) => Array.from({ length: frames }, () => watch.add(ms)).some(Boolean);
    assert.equal(run(new FrameWatch(), 16.7, 1000), false);
    assert.equal(run(new FrameWatch(), 40, 180), true);
    const loading = new FrameWatch();
    assert.equal(run(loading, 60, 120) || run(loading, 16.7, 600), false);
});
