/** Every element and component of the app as the design tool shows it: built, resized, tapped, addressed, destroyed. */
import '@unit/dom';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Container } from 'pixi.js';
import * as components from '@app/components';
import * as elements from '@app/elements';
import { REPO, running, sleep, testApp } from '@unit/app';
import { boxOf, tapAt, tappable } from '@unit/tap';
import { Frame } from '../src/canvas/Frame';
import { partAt, pathOf, walkParts } from '../src/canvas/parts';
import { LIBRARY, PAGES, baseFrameId, entry, pageOfId } from '../src/library';
import { loadGold } from '../src/library/gold';

const app = testApp();
const gold = await loadGold(app.injector);
const parts = LIBRARY.filter((e) => e.level !== 'games');
const quiet = running();

/** Errors a part prints instead of throwing. */
const printed: string[] = [];
console.error = (...args: unknown[]) => {
    const line = args.map(String).join(' ');
    if (!/WebGL/.test(line)) printed.push(line); // there is no WebGL here: the 3D parts show their stand-in
};

/** Exported classes without an entry of their own. A new part must not land here: give it samples. */
const NOT_SHOWN = {
    'elements/Control': 'the base of the controls',
    'elements/Spinner': 'shown with ProgressBar',
    // no samples yet (seen only in their games)
    'components/ColourSquareBoard': '',
    'components/NavalShot': '',
    'components/PathBoard': '',
    'components/SamuraiView': '',
    'components/SprintView': '',
};

test('every element and component of the app has its place in the tool', () => {
    const shown = new Set(parts.map((e) => `${e.level}/${e.name}`));
    const missing: string[] = [];
    for (const [level, all, base] of [['elements', elements, elements.Element], ['components', components, components.Component]] as const) {
        for (const [name, value] of Object.entries(all)) {
            if (typeof value === 'function' && value.prototype instanceof base && !shown.has(`${level}/${name}`)) missing.push(`${level}/${name}`);
        }
    }
    assert.deepEqual(missing.filter((name) => !(name in NOT_SHOWN)), [], 'add an entry in design/src/library');
    assert.deepEqual(Object.keys(NOT_SHOWN).filter((name) => !missing.includes(name)), [], 'has an entry now: take it off the list');
    assert.equal(new Set(LIBRARY.map((e) => e.id)).size, LIBRARY.length);
    for (const e of parts) assert.doesNotThrow(() => readFileSync(`${REPO}/${e.file}`), `${e.id}: ${e.file}`);
});

test('pages and addresses', () => {
    assert.equal(pageOfId('elements/button'), 'elements');
    assert.equal(pageOfId('games/belot@s1'), 'games/belot');
    assert.equal(baseFrameId('games/belot@s1'), 'games/belot');
    assert.equal(pageOfId('nothing/here'), null);
    assert.equal(entry('components/hand')?.name, 'Hand');
    assert.equal(new Set(PAGES.map((p) => p.id)).size, PAGES.length);
});

for (const e of parts) {
    test(`${e.id}`, async () => {
        printed.length = 0;
        const frame = new Frame(e, app.injector, () => gold);
        const stage = new Container();
        stage.addChild(frame.view);
        await frame.build({});
        assert.equal(frame.state, 'ready', frame.error ?? '');
        assert.ok(frame.width > 0 && frame.height > 0 && Number.isFinite(frame.width + frame.height), `${frame.width} × ${frame.height}`);
        const all = walkParts(frame.root).map(({ part }) => part);
        assert.ok(all.length > 0, 'shows no part');
        for (const part of all) {
            assert.equal(partAt(pathOf(part, frame.root), frame.root), part, `address of ${part.label}`);
            const { x, y, width, height } = part.getBounds();
            assert.ok([x, y, width, height].every(Number.isFinite), `${part.label} at ${x},${y} ${width}×${height}`);
        }
        // the inspector sends a part its own settings back: nothing may break
        for (const part of all) if (!part.destroyed) part.configure({} as never);
        for (const part of tappable(frame.root)) {
            if (part.destroyed) continue;
            const { x, y, width, height } = boxOf(part);
            tapAt(part, x + width / 2, y + height / 2);
            if (!part.destroyed) tapAt(part, x + 2, y + 2, { x: x + width - 2, y: y + height - 2 });
        }
        await sleep(40);
        for (const part of walkParts(frame.root)) assert.ok([part.part.x, part.part.y].every(Number.isFinite), `${part.part.label} after the taps`);
        frame.dispose();
        stage.destroy({ children: true });
        assert.deepEqual(printed, []);
    });
}

test('nothing goes on moving after the parts were destroyed', async () => {
    for (let i = 0; i < 100 && running().ticker > quiet.ticker; i++) await sleep(50);
    assert.equal(running().ticker, quiet.ticker);
});
