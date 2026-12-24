/**
 * What every game of the catalog must do, whatever its rules (the rules have the simulations of tools/check/logic):
 * start from its own pack, take only files that a build of this game alone has, lay itself out on every screen, open its menu once, start again, survive wild tapping and
 * damaged saved data, and leave nothing running when it is closed. A new game is tested by itself.
 *
 * games-1 … games-4.test.ts run a quarter of the catalog each, side by side.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { Container } from 'pixi.js';
import { Modal } from '../../../src/components';
import { packFiles } from '../../../scripts/pack-files.mjs';
import { GAMES } from '../../../src/core/game/catalog';
import type { AnyGame, LaunchedGame } from '../../../src/core/game/launch';
import { PHONE, REPO, running, sleep, startGame, taken } from './app';
import { fastClock, page } from './dom';
import { boxOf, byText, seeded, tap, tapAt, tappable } from './tap';

/** The page's clock runs this much faster; every time below is in the page's milliseconds. */
const SPEED = 30;
const SCREENS: [string, number, number, number][] = [
    ['small phone', 320, 520, 48],
    ['phone', PHONE.width, PHONE.height, 48],
    ['phone held sideways', 844, 342, 48],
    ['tablet', 820, 1132, 48],
    ['desktop', 1440, 852, 48],
];
const TAPS = 80;
/** Longest time a closed game may still be finishing an animation. */
const SETTLE_MS = 60_000;
/** Timers that outlive a game on purpose, with the reason. */
const LINGER: Record<string, number> = {
    associations: 1, // the demo server in the page looks for empty rooms once a minute
};
/** What an older version, a full disk or a curious player may leave behind. */
const DAMAGED = ['{"broken', 'null', '[]', '-1', '{"level":"none","best":"x"}'];

const dialogs = (view: Container) => view.children.filter((part) => part instanceof Modal && !part.destroyed) as Container[];

function openMenu({ game, host }: LaunchedGame, title: string): void {
    if (game.hasMenu) game.commands.send({ type: 'menu', payload: undefined });
    else host.openRulesMenu(title, () => game.commands.emit('restart'));
}

function everyPart(root: Container, visit: (part: Container) => void): void {
    visit(root);
    for (const child of root.children) everyPart(child as Container, visit);
}

/** Waits until no more is running than `limit`, or gives up; returns what still is. */
async function settled(limit: { timers: number; ticker: number }): Promise<{ timers: number; ticker: number }> {
    const end = Date.now() + SETTLE_MS;
    let now = running();
    while ((now.timers > limit.timers || now.ticker > limit.ticker) && Date.now() < end) {
        await sleep(300);
        now = running();
    }
    return now;
}

/** The state of the game's machine as text, to see that something happened („“ = it keeps none we can read). */
function stateOf(game: AnyGame): string {
    const snapshot = (game as unknown as { logic?: { snapshot?: { value: unknown; context: unknown } | null } }).logic?.snapshot;
    try {
        return snapshot ? JSON.stringify([snapshot.value, snapshot.context]) : '';
    } catch {
        return '';
    }
}

/** The files (or folders) the played game took that its own build would not have (scripts/pack-files.mjs). */
function missingAlone(folder: string): string[] {
    const { files } = packFiles(JSON.parse(readFileSync(join(REPO, 'app/src', folder, 'game.json'), 'utf8')), join(REPO, 'app/public/asset-packs'));
    return [...new Set(taken)].filter((path) => !files.some((file) => (path.endsWith('/') ? file.startsWith(path) : file === path)));
}

export function everyGame(part: number, parts: number): void {
    const games = GAMES.filter((_, i) => i % parts === part - 1);
    /** Errors a game printed: the machine's own errors go to the console, not to the caller. */
    let printed: string[] = [];
    let realClock = () => {};
    const consoleError = console.error;
    before(() => {
        realClock = fastClock(SPEED);
        console.error = (...args: unknown[]) => void printed.push(args.map((a) => (a instanceof Error ? a.stack : String(a))).join(' '));
    });
    after(() => {
        realClock();
        console.error = consoleError;
    });
    /** A 3D view needs WebGL, which this page does not have: it says so and the game goes on without the picture. */
    const errors = () => printed.filter((line) => !/WebGL/.test(line));

    describe(`games ${part}/${parts}`, () => {
        let played = 0;
        for (const { id, name, folder } of games) {
            test(`${name} (${id})`, async () => {
                printed = [];
                taken.length = 0;
                page.storage.clear();
                const idle = running();
                const launched = await startGame(id);
                const { game, host } = launched;
                assert.ok(game.isRunning, 'running after start()');
                assert.ok(host.content.children.length > 0, 'something is on the scene');

                for (const [screen, width, height, top] of SCREENS) {
                    host.resize(width, height, top);
                    everyPart(host.view, (item) => {
                        const numbers = [item.x, item.y, item.scale.x, item.scale.y, item.rotation, item.alpha];
                        assert.ok(numbers.every(Number.isFinite), `${screen}: ${item.label} is at ${numbers.join(', ')}`);
                    });
                }
                host.resize(PHONE.width, PHONE.height, 48);

                openMenu(launched, name);
                openMenu(launched, name);
                assert.equal(dialogs(host.view).length, 1, 'the menu opens once');
                const back = byText(dialogs(host.view)[0], 'Назад');
                if (back) {
                    await sleep(600);
                    tap(back);
                    const end = Date.now() + 10_000;
                    while (dialogs(host.view).length && Date.now() < end) await sleep(100);
                    assert.equal(dialogs(host.view).length, 0, '„Назад“ closes the menu');
                }

                game.commands.emit('restart');
                assert.ok(game.isRunning, 'running after a restart');

                // Wild tapping, the same points every time: no handler may throw, whatever is pressed when.
                const random = seeded(17);
                const start = stateOf(game);
                let changed = false;
                for (let i = 0; i < TAPS; i++) {
                    const targets = tappable(dialogs(host.view).at(-1) ?? host.view); // a dialog covers the rest
                    if (targets.length) {
                        const target = targets[Math.floor(random() * targets.length)];
                        const box = boxOf(target);
                        const point = () => ({ x: box.x + box.width * random(), y: box.y + box.height * random() });
                        const from = point();
                        tapAt(target, from.x, from.y, random() < 0.25 ? point() : from);
                    }
                    await sleep(i % 8 === 0 ? 1500 : 200);
                    changed ||= stateOf(game) !== start;
                }
                if (changed) played++;
                assert.ok(game.isRunning, 'running after the taps');

                game.destroy();
                game.destroy();
                game.commands.emit('restart');
                host.dispose();
                launched.app.injector.dispose();
                assert.ok(game.destroyed);
                const limit = { timers: idle.timers + (LINGER[id] ?? 0), ticker: idle.ticker };
                const left = await settled(limit);
                assert.ok(left.timers <= limit.timers, `${left.timers - limit.timers} timer(s) still run after the game was closed`);
                assert.ok(left.ticker <= limit.ticker, `${left.ticker - limit.ticker} animation(s) still run after the game was closed`);
                assert.deepEqual(errors(), [], 'nothing was printed as an error');
                assert.deepEqual(missingAlone(folder), [], 'files a build of this game alone would not have: add them to packFiles in game.json');
            });
        }
        // Chess needs an exact move and a 3D scene needs WebGL, but most games must react to a finger.
        test('the taps play most of the games', () => assert.ok(played >= games.length * 0.65, `${played} of ${games.length} games changed`));
    });

    describe(`damaged saved data ${part}/${parts}`, () => {
        for (const { id, name } of games) {
            test(`${name} (${id}) starts`, async () => {
                printed = [];
                const read = page.storage.getItem;
                try {
                    for (const text of DAMAGED) {
                        page.storage.getItem = () => text;
                        const { game, host } = await startGame(id);
                        assert.ok(game.isRunning, `with ${text}`);
                        game.destroy();
                        host.dispose();
                    }
                } finally {
                    page.storage.getItem = read;
                }
                assert.deepEqual(errors(), []);
            });
        }
    });
}
