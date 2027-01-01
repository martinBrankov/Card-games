/** The connection to a game server: requests, the queue while offline, reconnecting, bad frames, both transports. */
import './dom';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { GameNetworkClient } from '../../../src/core/net/GameNetworkClient';
import type { MockTransport } from '../../../src/core/net/MockTransport';
import { NetworkClient, RequestError, type NetworkOptions } from '../../../src/core/net/NetworkClient';
import { WebSocketTransport, secureSocketUrl } from '../../../src/core/net/WebSocketTransport';
import { decode, encode } from '../../../src/core/net/protocol';
import { running, sleep, until } from './app';

const open: { destroy(): void }[] = [];
afterEach(async () => {
    for (const client of open.splice(0)) client.destroy();
    await until(() => running().timers === 0, 1000);
    assert.equal(running().timers, 0, 'a timer was left after destroy');
});

/** A client on the in-memory server, fast. */
function mocked(options: Omit<NetworkOptions, 'mock' | 'url'> = {}, mock: object = {}) {
    const net = new NetworkClient({ mock: { latency: 1, connectDelay: 1, ...mock }, reconnect: { baseDelay: 10, maxDelay: 20 }, ...options });
    open.push(net);
    const states: string[] = [];
    net.events.on('state').subscribe((s) => states.push(s));
    return { net, states, server: net.mock as MockTransport };
}
const code = (wanted: string) => (error: unknown) => error instanceof RequestError && error.code === wanted;

test('frames: only a JSON object with a type is a message', () => {
    for (const raw of ['', 'x', 'null', '3', '"ping"', '[]', '{}', '{"type":3}', '{"type":""}']) assert.equal(decode(raw), null, raw);
    assert.equal(decode(encode({ type: 'ping', ts: 5 }))?.ts, 5);
    assert.equal(typeof decode('{"type":"ping","ts":"yesterday"}')?.ts, 'number');
});

test('a request gets its own answer, a refusal is an error with the server`s words', async () => {
    const { net, server, states } = mocked();
    server.handle('add', (p) => (p as number) + 1).handle('join', () => { throw new Error('Пълна стая'); });
    server.handle('slow', async () => (await sleep(20), 'slow'));
    await net.connect();
    assert.deepEqual(await Promise.all([net.request('slow'), net.request('add', 1), net.request('add', 5)]), ['slow', 2, 6]);
    await assert.rejects(net.request('join'), (e: Error) => code('server')(e) && e.message === 'Пълна стая');
    await assert.rejects(net.request('unknown'), code('server'));
    assert.deepEqual(states, ['connecting', 'open']);
});

test('what is sent before the connection opens goes out after it, in order', async () => {
    const { net, server } = mocked();
    const got: unknown[] = [];
    server.handle('move', (p) => void got.push(p));
    net.send('move', 1);
    net.send('move', 2);
    assert.equal(net.queuedCount, 2);
    await net.connect();
    net.send('move', 3);
    await until(() => got.length >= 3);
    assert.deepEqual(got, [1, 2, 3]);
});

test('a connection that only looks open: the server`s silence after a message connects again, its answers do not', async () => {
    const { net, server, states } = mocked({ silence: 40 });
    const got: unknown[] = [];
    server.handle('move', (p) => void got.push(p));
    await net.connect();
    net.send('move', 1);
    await sleep(80);
    assert.deepEqual(states, ['connecting', 'open'], 'an answer came');
    const real = server.send;
    server.send = () => undefined; // the phone slept: what is sent goes nowhere
    net.send('move', 2);
    await until(() => states.includes('reconnecting'));
    server.send = real;
    await until(() => states.length === 4);
    net.send('move', 3);
    await until(() => got.length === 2);
    assert.deepEqual(got, [1, 3]);
    assert.deepEqual(states, ['connecting', 'open', 'reconnecting', 'open']);
});

test('a lost connection: requests on the way fail, then it connects again by itself and sends the rest', async () => {
    const { net, server, states } = mocked();
    server.handle('never', () => new Promise(() => {})).handle('late', () => 'ok');
    await net.connect();
    const lost = assert.rejects(net.request('never'), code('disconnected'));
    await sleep(5);
    net.drop();
    await lost;
    assert.equal(await net.request('late'), 'ok');
    assert.deepEqual(states, ['connecting', 'open', 'reconnecting', 'open']);
});

test('it gives up after the attempts it was given; connect() then fails and may be tried again', async () => {
    const { net, server, states } = mocked({ reconnect: { baseDelay: 1, maxDelay: 2, maxAttempts: 2 } }, { failConnect: true });
    await assert.rejects(net.connect());
    assert.deepEqual(states, ['connecting', 'reconnecting', 'closed']);
    server.options.failConnect = false;
    await net.connect();
    assert.ok(net.isOpen);
});

test('a request that times out is not sent later; disconnect() does not reconnect', async () => {
    const { net, server, states } = mocked();
    let asked = 0;
    server.handle('pay', () => ++asked);
    await assert.rejects(net.request('pay', undefined, 5), code('timeout'));
    await net.connect();
    await sleep(10);
    assert.equal(asked, 0, 'a payment the player was told had failed');
    net.disconnect();
    await sleep(40);
    assert.equal(states.at(-1), 'closed');
});

test('destroy: waiting requests end, later calls are refused', async () => {
    const { net } = mocked();
    const waiting = assert.rejects(net.request('x'), code('destroyed'));
    net.destroy();
    net.destroy();
    await waiting;
    assert.throws(() => net.send('x'));
    assert.throws(() => net.connect());
});

test('GameNetworkClient: a game`s own server in the page, errors as plain codes', async () => {
    const client = new GameNetworkClient({
        url: null,
        localServer: {
            connect: ({ send }) => ({
                receive: (msg) => send({ type: msg.type, replyTo: msg.id, ts: 1, ...(msg.type === 'join' ? { payload: 'Б7' } : { error: 'room_full' }) }),
                close() {},
            }),
        },
    });
    open.push(client);
    const states: string[] = [];
    client.state$.subscribe((s) => states.push(s));
    await client.connect();
    assert.equal(client.kind, 'mock');
    assert.equal(await client.request('join'), 'Б7');
    await assert.rejects(client.request('sit'), { message: 'room_full' });
    client.destroy();
    assert.deepEqual(states.slice(0, 3), ['idle', 'connecting', 'open']);
});

test('a page over https opens only wss, except to this computer', () => {
    assert.equal(secureSocketUrl('ws://api.gamuko.com/chess', 'https:'), 'wss://api.gamuko.com/chess');
    assert.equal(secureSocketUrl('ws://localhost:8787', 'https:'), 'ws://localhost:8787');
    assert.equal(secureSocketUrl('ws://localhost.example.com/x', 'https:'), 'wss://localhost.example.com/x');
    assert.equal(secureSocketUrl('ws://api.gamuko.com', 'http:'), 'ws://api.gamuko.com');
});

test('WebSocketTransport: text frames in, bad frames and binary are errors, a wrong address is a failed close', async (t) => {
    class FakeSocket {
        static OPEN = 1;
        static last: FakeSocket;
        readyState = 0;
        sent: string[] = [];
        onopen?: () => void;
        onmessage?: (e: { data: unknown }) => void;
        onclose?: (e: object) => void;
        constructor(readonly url: string) {
            if (!/^wss?:/.test(url)) throw new Error('bad address');
            FakeSocket.last = this;
        }
        send(text: string) { this.sent.push(text); }
        close() { this.readyState = 3; }
    }
    const real = globalThis.WebSocket;
    globalThis.WebSocket = FakeSocket as never;
    t.after(() => (globalThis.WebSocket = real));

    const transport = new WebSocketTransport('wss://api.gamuko.com/chess');
    const heard: string[] = [];
    transport.events.signals$.subscribe(({ type }) => heard.push(type));
    assert.throws(() => transport.send({ type: 'x', ts: 1 }));
    transport.connect();
    FakeSocket.last.readyState = 1;
    FakeSocket.last.onopen?.();
    transport.send({ type: 'x', ts: 1 });
    assert.deepEqual(FakeSocket.last.sent, ['{"type":"x","ts":1}']);
    FakeSocket.last.onmessage?.({ data: '{"type":"turn","ts":1}' });
    FakeSocket.last.onmessage?.({ data: '<html>' });
    FakeSocket.last.onmessage?.({ data: new ArrayBuffer(2) });
    assert.deepEqual(heard, ['open', 'message', 'error', 'error']);

    const wrong = new WebSocketTransport('nonsense');
    const events: string[] = [];
    wrong.events.signals$.subscribe(({ type }) => events.push(type));
    wrong.connect();
    await until(() => events.length >= 2);
    assert.deepEqual(events, ['error', 'close']);
});

test('the server sends the player to another one: only to a server of ours', (t) => {
    const before = globalThis.location;
    const went: string[] = [];
    Object.defineProperty(globalThis, 'location', { configurable: true, value: { search: '', href: 'https://gamuko.com/play.html', protocol: 'https:', replace: (url: string) => went.push(url) } });
    t.after(() => Object.defineProperty(globalThis, 'location', { configurable: true, value: before }));
    const client = new GameNetworkClient({ url: 'wss://api.gamuko.com/s92/games/chess' });
    t.after(() => client.destroy());
    const say = (url: unknown, type = 'server:move') => (client as unknown as { move(m: object): void }).move({ type, payload: { url }, ts: 0 });
    const next = 'https://fsn1-a1b2.rt.gamuko.com/s93/games/chess/enter#ticket';
    for (const url of ['https://evil.com/s93/games/chess/enter#t', 'javascript:alert(1)', undefined, 'https://api.gamuko.com/s93/games/chess']) say(url);
    say(next, 'table:view');
    assert.deepEqual(went, []);
    say(next);
    assert.deepEqual(went, [next]);
});
