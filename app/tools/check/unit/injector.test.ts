/** Core's dependency injection: services, scopes, parts with their context, cleaning up. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Injector, Token } from '../../../src/core/di/Injector';
import { APP_BUS, THEME } from '../../../src/core/di/tokens';
import { Button, DEFAULT_THEME, SignalBus } from '../../../src/elements';
import { testApp } from './app';

const A = new Token<{ n: number }>('a');

test('values, singletons and transients', () => {
    let made = 0;
    const di = new Injector().singleton(A, () => ({ n: ++made }));
    assert.equal(made, 0, 'made when first asked for');
    assert.equal(di.get(A), di.get(A));
    const B = new Token<object>('b');
    di.transient(B, () => ({}));
    assert.notEqual(di.get(B), di.get(B));
    assert.throws(() => di.get(new Token('missing')), /missing/);
    assert.ok(di.has(A) && !di.has(new Token('missing')));
});

test('a scope sees its parent, keeps its own, and disposes only its own', () => {
    let disposed = 0;
    const parent = new Injector().value(A, { n: 1 });
    const child = parent.child();
    assert.equal(child.get(A).n, 1);
    child.value(A, { n: 2 });
    assert.deepEqual([child.get(A).n, parent.get(A).n], [2, 1]);
    const S = new Token<{ dispose(): void }>('service');
    child.singleton(S, () => ({ dispose: () => disposed++ }));
    child.get(S);
    child.dispose();
    assert.equal(disposed, 1);
    assert.equal(parent.get(A).n, 1);
});

test('parts get the theme of their scope, a bus address by id, and go with the scope', () => {
    const { injector } = testApp();
    const scope = injector.child();
    scope.value(THEME, { ...DEFAULT_THEME, accent: 0x123456 });
    const made: object[] = [];
    const stop = injector.onCreate((part) => made.push(part));
    const button = scope.create(Button, { id: 'ok', texts: { label: 'Да' } });
    assert.deepEqual(made, [button], 'hooks of the parent run for its scopes');
    stop();
    const other = scope.create(Button, {});
    assert.equal(made.length, 1, 'a removed hook is quiet');
    assert.equal((button as unknown as { context: { theme: { accent: number } } }).context.theme.accent, 0x123456);
    let pressed = 0;
    (injector.get(APP_BUS) as SignalBus).from('ok').subscribe((s) => (pressed += s.type === 'press' ? 1 : 0));
    button.output.emit('press');
    assert.equal(pressed, 1);
    scope.dispose();
    assert.ok(button.destroyed && other.destroyed);
});
