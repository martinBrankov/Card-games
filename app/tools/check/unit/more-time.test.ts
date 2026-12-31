/** More time by consent (`game/online/moreTime.ts`) at every game of the common tables: the game stands, then goes on. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TableView } from '../../../src/game/online/TableGame';
import { TableServer } from '../../../src/game/online/TableServer';
import { online as airHockey } from '../../../src/game/air-hockey/online';
import { online as tableTennis } from '../../../src/game/table-tennis/online';
import * as games from '../logic/online-games';
import { sleep, until } from './app';

/** `pace` 0.01: a move is 150 ms, an answer 150 ms. */
async function late(game: any): Promise<void> {
    const server = new TableServer(game, { private: true, pace: 0.01, turnMs: 15_000 });
    const people = Array.from({ length: game.seats }, (_, i) => {
        const got: { type: string; payload: any }[] = [];
        const session = server.connect({ send: ({ type, payload }) => void got.push({ type, payload }) }, { operator: 'o', player: 'p' + i, name: 'P' + i } as never);
        const say = (type: string, payload?: object) => session.receive({ type, payload, ts: 0 });
        return { got, say, all: (type: string) => got.filter((m) => m.type === type).map((m) => m.payload) };
    });
    try {
        for (const { say } of people) say('table:join');
        for (const times of [1, 2]) {
            await until(() => people.every((p) => p.all('match:late').length === times), 20_000);
            assert.deepEqual(people.map((p) => p.all('match:late').length), people.map(() => times), `${game.id}: everybody is asked`);
            assert.equal(people.filter((p) => p.all('match:late').at(-1).own).length, 1, `${game.id}: one is late`);
            const views = () => people.map((p) => p.all('table:view').length);
            const before = views();
            await sleep(20);
            assert.deepEqual(views(), before, `${game.id}: the table stands`);
            for (const p of people) p.say('match:more', { yes: true });
            assert.ok(people.every((p) => p.all('match:more').length === times), `${game.id}: everybody hears the answer`);
            await until(() => views().every((n, i) => n > before[i]));
            const view: TableView = people[0].all('table:view').at(-1);
            assert.ok(game.arcade || view.clock! > 75, `${game.id}: a new clock, not ${view.clock}`);
            assert.ok(people.every((p) => !p.all('table:closed').length && !p.all('table:left').length), `${game.id}: nobody has lost`);
        }
    } finally {
        for (const { say } of people) say('table:leave');
        server.dispose();
    }
}

// „Война“ has no turns: both turn their cards over together.
test('every game goes on after the others gave more time, again and again', async () => {
    const done = await Promise.allSettled(([...Object.values(games), airHockey, tableTennis] as any[]).filter((game) => game.id !== 'war').map(late));
    assert.deepEqual(done.flatMap((one) => (one.status === 'rejected' ? [String(one.reason.message)] : [])), []);
});
