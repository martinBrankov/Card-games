/** Every element and component of the app, in the looks the games use (samples in parts/): built, tapped, redrawn, destroyed. */
import '@unit/dom';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Container } from 'pixi.js';
import * as components from '@app/components';
import * as elements from '@app/elements';
import { REPO, running, sleep, testApp } from '@unit/app';
import { boxOf, tapAt, tappable } from '@unit/tap';
import { COMPONENTS } from './parts/components';
import { ELEMENTS } from './parts/elements';
import { loadGold } from './parts/gold';

const app = testApp();
const gold = await loadGold(app.injector);
const parts = [...ELEMENTS, ...COMPONENTS];
const quiet = running();

/** Errors a part prints instead of throwing. */
const printed: string[] = [];
console.error = (...args: unknown[]) => {
    const line = args.map(String).join(' ');
    if (!/WebGL/.test(line)) printed.push(line); // there is no WebGL here: the 3D parts show their stand-in
};

type Part = elements.Element<object, object, object>;

/** Every element and component under a node, depth first. */
function partsIn(node: Container): Part[] {
    return node.children.flatMap((child) => [...(child instanceof elements.Element ? [child as Part] : []), ...partsIn(child as Container)]);
}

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

test('every element and component of the app has samples', () => {
    const shown = new Set(parts.map((e) => `${e.level}/${e.name}`));
    const missing: string[] = [];
    for (const [level, all, base] of [['elements', elements, elements.Element], ['components', components, components.Component]] as const) {
        for (const [name, value] of Object.entries(all)) {
            if (typeof value === 'function' && value.prototype instanceof base && !shown.has(`${level}/${name}`)) missing.push(`${level}/${name}`);
        }
    }
    assert.deepEqual(missing.filter((name) => !(name in NOT_SHOWN)), [], 'add an entry in app/tools/check/unit/parts');
    assert.deepEqual(Object.keys(NOT_SHOWN).filter((name) => !missing.includes(name)), [], 'has an entry now: take it off the list');
    assert.equal(new Set(parts.map((e) => e.id)).size, parts.length);
    for (const e of parts) assert.doesNotThrow(() => readFileSync(`${REPO}/${e.file}`), `${e.id}: ${e.file}`);
});

for (const e of parts) {
    test(`${e.id}`, async () => {
        printed.length = 0;
        const scope = app.injector.child();
        const { view, width, height } = e.build({ create: (type, settings) => scope.create(type, settings ?? {}), gold });
        assert.ok(width > 0 && height > 0 && Number.isFinite(width + height), `${width} × ${height}`);
        const stage = new Container();
        stage.addChild(view);
        const all = partsIn(view);
        assert.ok(all.length > 0, 'shows no part');
        for (const part of all) {
            const { x, y, width: w, height: h } = part.getBounds();
            assert.ok([x, y, w, h].every(Number.isFinite), `${part.label} at ${x},${y} ${w}×${h}`);
        }
        // an empty patch draws everything again: nothing may break
        for (const part of all) if (!part.destroyed) part.configure({} as never);
        for (const part of tappable(view)) {
            if (part.destroyed) continue;
            const { x, y, width, height } = boxOf(part);
            tapAt(part, x + width / 2, y + height / 2);
            if (!part.destroyed) tapAt(part, x + 2, y + 2, { x: x + width - 2, y: y + height - 2 });
        }
        await sleep(40);
        for (const part of partsIn(view)) assert.ok([part.x, part.y].every(Number.isFinite), `${part.label} after the taps`);
        stage.destroy({ children: true });
        scope.dispose();
        assert.deepEqual(printed, []);
    });
}

test('nothing goes on moving after the parts were destroyed', async () => {
    for (let i = 0; i < 100 && running().ticker > quiet.ticker; i++) await sleep(50);
    assert.equal(running().ticker, quiet.ticker);
});
