/** Core's services over the scene: the dialogs, the short messages, the on-screen keyboard, the watch for a new version. */
import './dom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { Container } from 'pixi.js';
import { UpdateChecker } from '../../../src/core/UpdateChecker';
import { KeyboardService } from '../../../src/core/services/KeyboardService';
import { ModalService } from '../../../src/core/services/ModalService';
import { ToastService } from '../../../src/core/services/ToastService';
import { TextInput } from '../../../src/elements';
import { PHONE, sleep, testApp, until } from './app';
import { page, visit } from './dom';
import { byText, tap, tappable, textOf } from './tap';

/** The part of `Stage` the services use. */
function testStage() {
    const { injector } = testApp();
    const listeners = new Set<(w: number, h: number) => void>();
    const overlay = new Container();
    const stage = { overlay, onResize: (fn: (w: number, h: number) => void) => (listeners.add(fn), fn(PHONE.width, PHONE.height), () => listeners.delete(fn)) };
    return { injector, overlay, listeners, stage: stage as never };
}
const later: (() => void)[] = [];
afterEach(() => later.splice(0).forEach((fn) => fn()));

test('a dialog answers with the button pressed, then leaves the scene', async () => {
    const { injector, overlay, listeners, stage } = testStage();
    const modals = new ModalService(injector, stage);
    const answer = modals.open({ texts: { title: 'Нова игра?', message: 'Играта ще бъде загубена.' }, buttons: [{ label: 'Отказ', value: 'no', secondary: true }, { label: 'Да', value: 'yes' }] });
    await until(() => !!byText(overlay, 'Да') && overlay.children[0].alpha > 0.99); // it fades in
    assert.match(textOf(overlay), /Нова игра\?.*Играта ще бъде загубена\./);
    const { x, y, width, height } = overlay.children[0].getBounds();
    assert.ok(x >= 0 && y >= 0 && x + width <= PHONE.width + 1 && y + height <= PHONE.height + 1);
    tap(byText(overlay, 'Да')!);
    assert.equal(await answer, 'yes');
    await until(() => overlay.children.length === 0);
    assert.equal(overlay.children.length, 0);
    assert.equal(listeners.size, 0, 'still listens for the size of the screen');
});

test('a tap outside closes only a dialog that allows it; a disabled button does nothing; closeAll closes the rest', async () => {
    const { injector, overlay, stage } = testStage();
    const modals = new ModalService(injector, stage);
    let first = '';
    void modals.open({ texts: { title: 'А' }, buttons: [{ label: 'Заключено', value: 'x', disabled: true }] }).then((v) => (first = v));
    await until(() => tappable(overlay).length >= 1);
    assert.ok(tappable(overlay).length >= 1);
    for (const part of tappable(overlay)) tap(part);
    await sleep(20);
    assert.equal(first, '');
    const second = modals.open({ texts: { title: 'Б' }, dismissValue: 'outside', buttons: [{ label: 'Ок', value: 'ok' }] });
    await until(() => tappable(overlay.children[1] as Container).length >= 1);
    tap(tappable(overlay.children[1] as Container)[0]);
    assert.equal(await second, 'outside');
    modals.closeAll('bye');
    await sleep(20);
    assert.equal(first, 'bye');
    await until(() => overlay.children.length === 0);
});

test('messages stack, a tap removes one, clear() removes all', async () => {
    const { injector, overlay, stage } = testStage();
    const toasts = new ToastService(injector, stage);
    toasts.show('Първо', 'info', 0);
    toasts.show('Второ', 'error', 0);
    const shown = () => tappable(overlay).map(textOf);
    await until(() => shown().length === 2);
    await sleep(300); // they slide to their places
    assert.equal(shown().length, 2);
    const [a, b] = tappable(overlay).map((part) => part.getBounds());
    assert.ok(a.y + a.height <= b.y || b.y + b.height <= a.y, 'one over the other');
    tap(tappable(overlay)[0]);
    toasts.show('Кратко', 'success', 30);
    await until(() => shown().length === 1);
    assert.equal(shown().length, 1);
    toasts.clear();
    await until(() => shown().length === 0);
    assert.equal(shown().length, 0);
});

test('the keyboard writes in the input that has the focus, and goes when none has', async () => {
    const { injector, overlay, stage } = testStage();
    const keyboard = new KeyboardService(injector, stage);
    const seen: boolean[] = [];
    keyboard.visibility$.subscribe((v) => seen.push(v.visible));
    const [name, code] = ['letters', 'digits'].map((charset) => injector.create(TextInput, { charset: charset as never }));
    const text = { name: '', code: '' };
    name.output.on('change').subscribe((v) => (text.name = v));
    code.output.on('change').subscribe((v) => (text.code = v));
    name.commands.emit('focus');
    assert.equal(keyboard.target, name);
    keyboard.keyboard.output.emit('key', 'ж');
    name.commands.emit('blur');
    code.commands.emit('focus');
    keyboard.keyboard.output.emit('key', '7');
    keyboard.keyboard.output.emit('key', '8');
    keyboard.keyboard.output.emit('backspace');
    await sleep(10);
    assert.deepEqual(text, { name: 'ж', code: '7' });
    assert.ok(keyboard.isShown, 'from one input to the other the keyboard stays');
    assert.ok(overlay.children.includes(keyboard.keyboard));
    code.commands.emit('blur');
    await sleep(10);
    assert.equal(seen.at(-1), false);
    assert.equal(keyboard.target, null);
    await sleep(500);
    injector.dispose();
});

test('a new version: reloads once, not for the same one, not while the player is busy, not without a network', async () => {
    const real = { fetch: globalThis.fetch, location: globalThis.location.href };
    later.push(() => ((globalThis.fetch = real.fetch), visit(real.location)));
    let live: string | null = 'aaaaaaa1';
    globalThis.fetch = (async () => {
        if (!live) throw new Error('offline');
        return new Response(JSON.stringify({ version: live }));
    }) as never;
    const went: string[] = [];
    const open = (query: string) => {
        visit(`https://test.local/play.html${query}`);
        (globalThis.location as unknown as { replace(url: string): void }).replace = (url) => went.push(url);
    };
    open('?game=chess');
    let busy = true;
    const checker = new UpdateChecker({ current: 'aaaaaaa1', reloadDelay: 1, interval: 60_000, canReload: () => !busy });
    assert.equal(await checker.check(), null);
    live = null;
    assert.equal(await checker.check(), null);
    live = 'bbbbbbb2';
    assert.equal(await checker.check(), 'bbbbbbb2');
    await sleep(10);
    assert.deepEqual(went, [], 'a player in the middle of a word');
    busy = false;
    checker.start();
    page.document.dispatchEvent(new Event('visibilitychange'));
    await until(() => went.length > 0);
    assert.deepEqual(went, ['https://test.local/play.html?game=chess&v=bbbbbbb']);
    assert.equal(await checker.check(), null, 'already leaving');
    open('?game=chess&v=bbbbbbb');
    assert.equal(await new UpdateChecker({ current: 'aaaaaaa1' }).check(), null, 'the old files again after the reload: no loop');
    const dev = new UpdateChecker({ current: 'dev' });
    dev.start();
    assert.equal(dev.enabled, false);
});
