/** What every game stands on: its lifecycle, its logic, what it keeps on the device, the frame it is laid out in. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BehaviorSubject } from 'rxjs';
import { assign, emit, setup } from 'xstate';
import { Game } from '../../../src/game/base/Game';
import { GameLogic } from '../../../src/game/base/GameLogic';
import { Mask } from '../../../src/game/online/hiding';
import type { GameHost, SceneSize } from '../../../src/game/base/GameHost';
import { WIDE_FRAME, fitBoardColumn, fitFrame, isWide, placeInTopRow } from '../../../src/game/base/FrameLayout';
import { addToLevel, memoryStorage, readJson, readLevels, readNumber, rememberedServer, writeJson, writeLevel } from '../../../src/game/base/GameStorage';
import { START_BALANCE, chips, loadBank, loadPicks, saveBank, savePicks, startBalance, stepBet, times } from '../../../src/game/casino-kit/bank';
import { browserPage, browserStorage } from '../../../src/core/game/browserPage';
import { page, visit } from './dom';
import { sleep, startGame } from './app';

/** A game that only writes down what happens to it. */
class Probe extends Game<{ texts: { title: string; note: string } }, { menu: void; go: number }, { done: number }> {
    log: string[] = [];
    readonly size$ = new BehaviorSubject<SceneSize>({ width: 0, height: 0 } as SceneSize);
    constructor(load: () => Promise<void> = async () => {}, host: object = {}) {
        const size$ = new BehaviorSubject<SceneSize>({ width: 0, height: 0 } as SceneSize);
        super('Probe', { texts: { title: 'A', note: 'B' } }, { texts: { title: 'C' } }, { loadPack: load, scene: { size$ }, ...host } as unknown as GameHost);
        this.size$ = size$;
    }
    get settings() { return this.config; }
    protected get assetPack() { return { pack: 'x', roles: [] } as never; }
    protected build() {
        this.log.push('build');
        this.onCommand('go', (n) => this.notify('done', n));
        this.useMenu(null, () => this.log.push('menu'));
    }
    protected layout(size: SceneSize) { this.log.push(`layout ${size.width}`); }
    protected run() { this.log.push('run'); }
    protected teardown() { this.log.push('teardown'); }
    later(ms: number) { this.afterDelay(ms, () => this.log.push('later')); }
    forget() { this.cancelDelays(); }
}

test('Game: load, build, layout, run – once; nothing is laid out at size 0', async () => {
    const game = new Probe();
    assert.deepEqual(game.settings.texts, { title: 'C', note: 'B' });
    await Promise.all([game.start(), game.start()]);
    assert.deepEqual(game.log, ['build', 'run']);
    game.size$.next({ width: 390, height: 800 } as SceneSize);
    assert.equal(game.log.at(-1), 'layout 390');
    assert.ok(game.isRunning && game.hasMenu && game.canRestartFromMenu);
    const done: number[] = [];
    game.output.on('done').subscribe((n) => done.push(n));
    game.commands.emit('go', 3);
    game.commands.emit('menu');
    assert.deepEqual([done, game.log.at(-1)], [[3], 'menu']);
    game.destroy();
    game.destroy();
    game.size$.next({ width: 500, height: 800 } as SceneSize);
    assert.equal(game.log.filter((l) => l === 'teardown').length, 1);
    assert.equal(game.log.at(-1), 'teardown');
    assert.ok(!game.canRestartFromMenu);
});

test('Game: at a table of the server the players` names take the places of the computer`s, in capitals too', async () => {
    const views$ = new BehaviorSubject({});
    let sat = 0;
    class Table extends Probe {
        protected override sitAt() { sat++; }
    }
    const game = new Table(undefined, { joinTable: async () => ({ names: [['Георги', 'Ани'], ['Мария', 'Георги']], views$ }) });
    game.settings.texts.note = 'ТИ 0 : 0 ГЕОРГИ · Георги и Мария';
    await game.start();
    assert.equal(game.settings.texts.note, 'ТИ 0 : 0 АНИ · Ани и Георги');
    assert.equal(sat, 1);
    game.destroy();
});

test('Game: closed while its pictures load → never built', async () => {
    let loaded!: () => void;
    const game = new Probe(() => new Promise<void>((done) => (loaded = done)));
    const starting = game.start();
    game.destroy();
    loaded();
    await starting;
    assert.ok(!game.log.includes('build'));
});

test('Game: the delays of a round end with the round and with the game', async () => {
    const game = new Probe();
    await game.start();
    game.later(5);
    await sleep(20);
    assert.equal(game.log.filter((l) => l === 'later').length, 1);
    game.later(5);
    game.forget();
    game.later(5);
    game.destroy();
    await sleep(20);
    assert.equal(game.log.filter((l) => l === 'later').length, 1);
});

const counter = setup({ types: { context: {} as { n: number }, input: {} as { n: number }, events: {} as { type: 'ADD' } | { type: 'END' }, emitted: {} as { type: 'added'; n: number } } }).createMachine({
    id: 'counter',
    context: ({ input }) => ({ n: input.n }),
    initial: 'open',
    states: {
        open: { on: { ADD: { actions: [assign({ n: ({ context }) => context.n + 1 }), emit(({ context }) => ({ type: 'added' as const, n: context.n }))] }, END: 'closed' } },
        closed: {},
    },
});
class CounterLogic extends GameLogic<typeof counter> {
    protected readonly machine = counter;
}

test('GameLogic: snapshots, announcements, what is allowed, a new start, the end', () => {
    const logic = new CounterLogic();
    const added: number[] = [];
    const values: number[] = [];
    logic.on$('added').subscribe((e) => added.push(e.n));
    logic.send({ type: 'ADD' }); // before the start: nothing happens
    assert.equal(logic.snapshot, null);
    logic.start({ n: 10 });
    logic.state$.subscribe((s) => values.push(s.context.n));
    logic.send({ type: 'ADD' });
    assert.ok(logic.can({ type: 'ADD' }));
    logic.send({ type: 'END' });
    assert.ok(!logic.can({ type: 'ADD' }));
    logic.start({ n: 0 });
    logic.send({ type: 'ADD' });
    assert.deepEqual(added, [11, 1]);
    assert.equal(values.at(-1), 1);
    logic.destroy();
    assert.equal(logic.snapshot, null);
    assert.ok(!logic.can({ type: 'ADD' }));
});

test('GameStorage: damaged values give the fallback, levels keep each other', () => {
    const storage = memoryStorage();
    storage.set('k', '{broken');
    assert.equal(readJson(storage, 'k', 7), 7);
    for (const wrong of ['[1]', '3', 'null', '"x"', '{']) {
        storage.set('k', wrong);
        assert.deepEqual(readLevels(storage, 'k'), {}, wrong);
    }
    writeLevel(storage, 'k', 'easy', 5);
    assert.equal(addToLevel(storage, 'k', 'hard'), 1);
    assert.equal(addToLevel(storage, 'k', 'hard', 2), 3);
    assert.deepEqual(readLevels(storage, 'k'), { easy: 5, hard: 3 });
    storage.set('n', 'abc');
    assert.equal(readNumber(storage, 'n', 4), 4);
    storage.set('n', '12');
    assert.equal(readNumber(storage, 'n'), 12);
    writeJson(storage, 'k', null);
    storage.set('k', null);
    assert.equal(storage.get('k'), null);
});

test('the address of a game server is remembered; „demo“ forgets it; anything but ws is refused', () => {
    const storage = memoryStorage();
    const at = (server: string | null) => rememberedServer({ param: () => server } as never, storage, 's');
    assert.equal(at(null), null);
    assert.equal(at('javascript:alert(1)'), null);
    assert.equal(at('https://evil.example'), null);
    assert.equal(at('wss://api.gamuko.com/chess'), 'wss://api.gamuko.com/chess');
    assert.equal(at(null), 'wss://api.gamuko.com/chess');
    assert.equal(at('demo'), null);
    assert.equal(at(null), null);
});

test('browserStorage and browserPage: the page, its keys, and a browser that keeps nothing', async () => {
    browserStorage.set('a', '1');
    assert.equal(browserStorage.get('a'), '1');
    browserStorage.set('a', null);
    assert.equal(browserStorage.get('a'), null);
    const real = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
    try {
        browserStorage.set('a', '1');
        assert.equal(browserStorage.get('a'), null);
    } finally {
        Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: real });
    }
    visit('https://gamuko.com/play.html?game=chess&server=demo');
    const { url, param } = browserPage();
    assert.equal(url, 'https://gamuko.com/play.html');
    assert.deepEqual([param('game'), param('nothing')], ['chess', null]);
    assert.ok(page.storage);
});

test('casino bank: a broken bank starts again, bets stop at the ends, numbers as in Bulgarian', () => {
    const storage = memoryStorage();
    for (const wrong of ['NaN', '-5', 'abc', '0', 'Infinity']) {
        storage.set('bank', wrong);
        assert.equal(startBalance(loadBank(storage, 'bank'), 10), START_BALANCE, wrong);
    }
    saveBank(storage, 'bank', 250);
    assert.equal(startBalance(loadBank(storage, 'bank'), 10), 250);
    assert.equal(startBalance(5, 10), START_BALANCE);
    assert.deepEqual([stepBet([10, 20, 50], 20, 1), stepBet([10, 20, 50], 50, 1), stepBet([10, 20, 50], 10, -1), stepBet([10, 20, 50], 33, 1)], [50, 50, 10, 20]);
    assert.equal(times(1.5), '1,5');
    assert.equal(chips(1234567).replace(/\s/g, '_'), '1_234_567');
    savePicks(storage, 'p', [3, 7]);
    assert.deepEqual(loadPicks(storage, 'p'), [3, 7]);
    storage.set('p', '[1,"x",null]');
    assert.deepEqual(loadPicks(storage, 'p'), [1]);
    storage.set('p', '{"a":1}');
    assert.equal(loadPicks(storage, 'p'), undefined);
});

test('the layout: a frame stays whole and centered, a board never leaves the screen', () => {
    const part = (layoutWidth = 100, layoutHeight = 100) => {
        const at = { x: 0, y: 0, s: 1 };
        return { at, layoutWidth, layoutHeight, position: { set: (x: number, y: number) => void Object.assign(at, { x, y }) }, scale: { set: (s: number) => void (at.s = s) } };
    };
    const size = (width: number, height: number, topInset = 0) => ({ width, height, topInset }) as SceneSize;
    assert.ok(isWide(size(1200, 675)) && !isWide(size(390, 796)) && !isWide(size(800, 800)));
    const { place, center, scale } = fitFrame(size(2400, 2000), WIDE_FRAME);
    assert.equal(scale, 2);
    const p = part();
    place(p, 0, 0);
    assert.deepEqual(p.at, { x: 0, y: 325, s: 2 });
    center(p, 600, 0);
    assert.deepEqual(p.at, { x: 1100, y: 325, s: 2 });
    for (const [w, h] of [[390, 796], [320, 480], [1280, 720], [2560, 1300], [844, 390]]) {
        for (const [bw, bh] of [[360, 360], [360, 720], [700, 300]]) {
            const board = part(bw, bh);
            fitBoardColumn(size(w, h, 48), board, 60, 90);
            const { x, y, s } = board.at;
            const label = `${w}×${h} board ${bw}×${bh}: ${x.toFixed()},${y.toFixed()} ×${s.toFixed(2)}`;
            assert.ok(s > 0 && x >= -1 && x + bw * s <= w + 1 && y >= -1 && y + bh * s <= h + 1, label);
        }
    }
    const title = part(300, 40);
    assert.equal(placeInTopRow(size(390, 796), title), false);
    assert.ok(placeInTopRow(size(390, 796, 48), title));
    assert.ok(title.at.y < 0 && title.at.x > 40 && title.at.x + 300 * title.at.s < 350);
});

test('PuzzleGame: a banner goes after its time, but never takes the next one with it', async () => {
    const { game } = await startGame('reversi');
    const puzzle = game as unknown as { showBanner(message: { title: string }, ms?: number): void; parts: { banner: { commands: { on(type: string): { subscribe(f: () => void): unknown } } } } };
    let hidden = 0;
    puzzle.parts.banner.commands.on('hide').subscribe(() => hidden++);
    puzzle.showBanner({ title: 'a' }, 20);
    await sleep(60);
    assert.equal(hidden, 1);
    puzzle.showBanner({ title: 'a' }, 20);
    puzzle.showBanner({ title: 'the end' });
    await sleep(60);
    assert.equal(hidden, 1, 'the old one`s time hid the new one');
    puzzle.showBanner({ title: 'a' }, 20);
    game.destroy();
    await sleep(60);
    assert.equal(hidden, 1, 'nothing after the game is closed');
});

test('Mask: a suit and rank that were only asked for (Macao) are no card: shown as they are, and the real card stays hidden', () => {
    let turn = 1;
    const mask = new Mask({ seen: (context, events) => [context.mine, events], named: ['choice'] }, () => (turn = 1 - turn) / 2);
    const card = (rank: string, suit: string) => ({ rank, suit });
    const view = mask.apply({
        context: { mine: [card('5', 'D')], theirs: [card('8', 'S'), card('K', 'H')] },
        events: [{ type: 'played', card: card('J', 'C'), choice: { suit: 'S', rank: '8' } }],
    });
    assert.deepEqual(view.events[0], { type: 'played', card: card('J', 'C'), choice: { suit: 'S', rank: '8' } });
    assert.deepEqual(view.context, { mine: [card('5', 'D')], theirs: [card('K', 'H'), card('8', 'S')] });
});
