/** The pictures of a play page by priority: the visible ones first, the rest behind the game, a held scene in between. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Container, Graphics, Sprite, Texture, TextureSource, type Ticker } from 'pixi.js';
import { afterFirstScreen, markPending, paintFrom, sceneNeeds } from '../../../src/elements/base/pending';
import { PictureQueue } from '../../../src/core/game/PictureQueue';
import { SceneGate, missingOnScreen } from '../../../src/core/game/SceneGate';
import { PICTURE_SIZES } from '../../../src/core/game/pictureSizes.generated';
import { sleep } from './app';

/** A queue whose files arrive when the test says so. */
function shelf() {
    const queue = new PictureQueue();
    const asked: string[] = [];
    const arrive = new Map<string, () => void>();
    const picture = (name: string, onDemand = false) => {
        const texture = new Texture({ source: new TextureSource({ width: 8, height: 8 }) });
        queue.add(texture.source, () => {
            asked.push(name);
            return new Promise<void>((resolve) => arrive.set(name, resolve));
        }, name, onDemand);
        return texture;
    };
    return { queue, asked, arrive, picture };
}

function ticker() {
    const log: string[] = [];
    return { log, ticker: { stop: () => log.push('stop'), start: () => log.push('start') } as unknown as Ticker };
}

test('PictureQueue: nothing before a screen asks, the visible first, the rest after the first screen', async () => {
    const { queue, asked, arrive, picture } = shelf();
    const later = picture('later');
    const seen = picture('seen');
    picture('portrait', true);
    let shown = false;
    void afterFirstScreen().then(() => (shown = true));
    await sleep(1);
    assert.deepEqual(asked, []);
    const root = new Container();
    root.addChild(new Sprite(seen));
    const hidden = root.addChild(new Sprite(later));
    hidden.visible = false;
    const covered = root.addChild(new Sprite(later)); // the page draws its own table over it (Belot)
    covered.renderable = false;
    const [load, ...others] = missingOnScreen(root);
    assert.equal(others.length, 0);
    const done = load();
    assert.deepEqual(asked, ['seen']);
    arrive.get('seen')!();
    await done;
    assert.equal(missingOnScreen(root).size, 0);
    assert.equal(shown, false);
    queue.open();
    await sleep(1);
    assert.equal(shown, true);
    assert.deepEqual(asked, ['seen', 'later']); // „portrait“ only when a screen shows it
    arrive.get('later')!();
});

test('SceneGate: a missing picture holds the last frame and the game until it is there', async () => {
    const { arrive, picture } = shelf();
    const { log, ticker: clock } = ticker();
    const busy: boolean[] = [];
    const root = new Container();
    const gate = new SceneGate(root, clock, (on) => busy.push(on));
    assert.equal(gate.pass(), true);
    root.addChild(new Graphics().rect(0, 0, 8, 8).fill({ texture: picture('level') }));
    assert.equal(gate.pass(), false);
    assert.equal(gate.held, true);
    assert.equal(gate.pass(), false);
    assert.deepEqual([log, busy], [['stop'], [true]]);
    arrive.get('level')!();
    await gate.clear();
    assert.equal(gate.held, false);
    assert.equal(gate.pass(), true);
    assert.deepEqual([log, busy], [['stop', 'start'], [true, false]]);
});

test('SceneGate: waits for the models of the scene, also when one fails', async () => {
    const gate = new SceneGate(new Container(), ticker().ticker, () => undefined);
    let fail!: (error: Error) => void;
    sceneNeeds(new Promise((_, reject) => (fail = reject)));
    assert.equal(gate.pass(), false);
    fail(new Error('no model'));
    await gate.clear();
    assert.equal(gate.pass(), true);
});

test('paintFrom: a picture painted from a missing one is missing too, and painted once', async () => {
    const original = new Texture({ source: new TextureSource({ width: 8, height: 8 }) });
    const baked = new Texture({ source: new TextureSource({ width: 8, height: 8 }) });
    let arrive!: () => void;
    const file = new Promise<void>((resolve) => (arrive = resolve));
    markPending(original.source, () => file);
    let painted = 0;
    paintFrom(original, baked, () => painted++);
    const root = new Container();
    root.addChild(new Sprite(baked));
    const [load] = missingOnScreen(root);
    void load();
    const done = load();
    assert.equal(painted, 0);
    original.source.resource = {} as never;
    arrive();
    await done;
    assert.equal(painted, 1);
    assert.equal(missingOnScreen(root).size, 0);
});

test('the sizes of the pack pictures are known', () => {
    assert.deepEqual(PICTURE_SIZES.emerald['players.webp'], [1254, 1254]);
    assert.ok(Object.keys(PICTURE_SIZES.gold).length > 1000);
});
