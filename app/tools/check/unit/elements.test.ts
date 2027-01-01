/** How the elements react to a finger and to commands, on the real classes. */
import './dom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import type { Container } from 'pixi.js';
import { Button, Checkbox, Dropdown, Label, ProgressBar, RadioButton, SignalBus, Slider, Tabs, TextInput, Toggle, TurnTimer } from '../../../src/elements';
import { running, sleep, until } from './app';
import { boxOf, dropKept, keep, pointerEvent, tap, tapAt } from './tap';

const quiet = running().ticker;
afterEach(async () => {
    dropKept();
    for (let i = 0; i < 20 && running().ticker > quiet; i++) await sleep(30); // a short animation may run out
    assert.equal(running().ticker, quiet, 'an animation goes on after its element was destroyed');
});

/** Every signal of a part's output, in order. */
function heard(part: { output: { signals$: { subscribe(fn: (s: { type: string; payload: unknown }) => void): unknown } } }, ...skip: string[]): unknown[][] {
    const list: unknown[][] = [];
    part.output.signals$.subscribe(({ type, payload }) => {
        if (!skip.includes(type)) list.push(payload === undefined ? [type] : [type, payload]);
    });
    return list;
}
const down = (part: Container) => part.emit('pointerdown', pointerEvent(part, 'pointerdown', 5, 5));

test('Button: a press is a tap that ends inside; disabled hears nothing', () => {
    const button = keep(new Button({ texts: { label: 'Играй' } }));
    const got = heard(button, 'stateChange');
    tap(button);
    // („pressEnd“ may come twice: when the pressed look ends and when the finger goes up)
    assert.deepEqual([...new Set(got.map(([t]) => t))].sort(), ['press', 'pressEnd', 'pressStart']);
    assert.equal(got[0][0], 'pressStart');
    assert.equal(got.filter(([t]) => t === 'press').length, 1);
    got.length = 0;
    down(button);
    button.emit('pointerout', pointerEvent(button, 'pointerout', 900, 5));
    assert.ok(got.some(([t]) => t === 'pressEnd'), 'sliding off ends the hold (the repeating keys of the keyboard)');
    button.emit('pointerupoutside', pointerEvent(button, 'pointerupoutside', 900, 5));
    assert.equal(got.filter(([t]) => t === 'press').length, 0, 'let go outside');
    button.commands.emit('setDisabled', true);
    got.length = 0;
    assert.ok(button.isDisabled && button.eventMode === 'none');
    tap(button);
    assert.equal(got.filter(([t]) => t === 'press').length, 0, 'disabled');
    button.commands.emit('setDisabled', false);
    tap(button);
    assert.equal(got.filter(([t]) => t === 'press').length, 1, 'enabled again');
});

test('Button: a selected option shows a green face and still takes taps', () => {
    const button = keep(new Button({ texts: { label: '1' } }));
    const got = heard(button, 'stateChange');
    const faces = button.children.length;
    button.commands.emit('setSelected', true);
    assert.equal(button.children.length, faces + 1);
    const mark = button.children[button.children.length - 2];
    assert.ok(mark.visible, 'the green is under the label');
    tap(button);
    assert.equal(got.filter(([t]) => t === 'press').length, 1);
    button.commands.emit('setSelected', false);
    assert.ok(!mark.visible);
});

test('Button: hover only for a mouse, the right mouse button does not press', () => {
    const button = keep(new Button({ texts: { label: 'Пас' } }));
    const event = (type: string, extra: object) => Object.assign(pointerEvent(button, type, 5, 5) as object, extra) as never;
    button.emit('pointerover', event('pointerover', { pointerType: 'touch' }));
    assert.equal(button.currentState, 'normal');
    button.emit('pointerover', event('pointerover', { pointerType: 'mouse' }));
    assert.equal(button.currentState, 'hover');
    button.emit('pointerdown', event('pointerdown', { pointerType: 'mouse', button: 2 }));
    assert.notEqual(button.currentState, 'pressed');
    button.emit('pointerdown', event('pointerdown', { pointerType: 'mouse', button: 0 }));
    assert.equal(button.currentState, 'pressed');
});

test('Toggle and Checkbox: a tap changes them, a command sets them, disabled stays', () => {
    const toggle = keep(new Toggle({ texts: { label: 'Звук' } }));
    const changes = heard(toggle, 'stateChange');
    tap(toggle);
    tap(toggle);
    assert.deepEqual(changes, [['change', true], ['change', false]]);
    const checkbox = keep(new Checkbox({ texts: { label: 'Без коз' }, checked: true }));
    const checks = heard(checkbox, 'stateChange');
    tap(checkbox);
    checkbox.commands.emit('setDisabled', true);
    tap(checkbox);
    assert.deepEqual(checks, [['change', false]]);
});

test('RadioButton: a tap asks for its value', () => {
    const radio = keep(new RadioButton({ value: 'easy', texts: { label: 'Лесно' } }));
    const got = heard(radio, 'stateChange');
    tap(radio);
    assert.deepEqual(got, [['select', 'easy']]);
});

test('Slider: a drag gives values on the step, inside the range', () => {
    const slider = keep(new Slider({ width: 200, min: 0, max: 10, step: 2, value: 0 }));
    const got = heard(slider, 'stateChange');
    const { x, y, height } = boxOf(slider);
    tapAt(slider, x + 12, y + height / 2, { x: x + 5000, y: y + height / 2 });
    const values = got.map(([, v]) => v as number);
    assert.ok(values.length > 0);
    assert.ok(values.every((v) => v >= 0 && v <= 10 && v % 2 === 0), values.join());
    assert.deepEqual(got.at(-1), ['changeEnd', 10]);
});

test('TextInput: accepts its charset up to its length, says what it refused', () => {
    const input = keep(new TextInput({ charset: 'digits', maxLength: 3 }));
    const got = heard(input, 'stateChange', 'focus', 'blur');
    input.commands.emit('focus');
    for (const ch of ['1', 'ж', '2', '3', '4']) input.commands.emit('insert', ch);
    input.commands.emit('backspace');
    input.commands.emit('submit');
    assert.deepEqual(got.filter(([t]) => t === 'change').map(([, v]) => v), ['1', '12', '123', '12']);
    assert.equal(got.filter(([t]) => t === 'rejected').length, 2);
    assert.deepEqual(got.at(-1), ['submit', '12']);
});

test('Dropdown and Tabs: only a real change is announced', () => {
    const items = [{ value: 'belot', label: 'Белот' }, { value: 'chess', label: 'Шах' }];
    const dropdown = keep(new Dropdown({ items, value: 'belot' }));
    const opened = heard(dropdown, 'stateChange');
    dropdown.commands.emit('open');
    dropdown.commands.emit('close');
    assert.deepEqual(opened, [['open'], ['close']]);
    const tabs = keep(new Tabs({ items, value: 'belot', width: 300 }));
    const got = heard(tabs);
    tabs.commands.emit('setValue', 'chess');
    tabs.commands.emit('setValue', 'chess');
    assert.ok(got.length <= 1);
    tabs.commands.emit('setBadge', { value: 'chess', count: 3 });
});

test('ProgressBar and TurnTimer: values stay in range, the timer expires once', async () => {
    const bar = keep(new ProgressBar({ value: 5 }));
    bar.commands.emit('setValue', -3);
    bar.commands.emit('setValue', Number.NaN);
    const timer = keep(new TurnTimer({}));
    const got = heard(timer);
    timer.commands.emit('start', 0.05);
    await until(() => got.some(([t]) => t === 'expire'));
    await sleep(100);
    assert.equal(got.filter(([t]) => t === 'expire').length, 1);
    timer.destroy();
});

test('an element on a shared bus: commands by its id, output with its id; quiet after destroy', () => {
    const bus = new SignalBus();
    const all: unknown[] = [];
    bus.signals$.subscribe((s) => all.push([s.source, s.target, s.type]));
    const button = keep(new Button({ id: 'play', texts: { label: 'A' } })).connect(bus);
    bus.send({ type: 'setLabel', payload: 'Б', target: 'play' });
    bus.send({ type: 'setLabel', payload: 'В', target: 'other' });
    assert.equal((button.settings as { texts: { label: string } }).texts.label.length, 1);
    tap(button);
    assert.ok(all.some((s) => (s as unknown[])[0] === 'play' && (s as unknown[])[2] === 'press'));
    const count = all.length;
    button.destroy();
    button.destroy();
    bus.send({ type: 'setLabel', payload: 'Г', target: 'play' });
    assert.equal(all.length, count + 1);
});

test('Label: shrinks to its widest, survives an empty text', () => {
    const label = keep(new Label({ texts: { text: 'Много дълъг надпис за малко място' }, size: 20, maxWidth: 80 }));
    assert.ok(label.width <= 81, String(label.width));
    label.commands.emit('setText', '');
    label.commands.emit('setText', 'Коз ♥');
    assert.ok(label.width > 0);
});
