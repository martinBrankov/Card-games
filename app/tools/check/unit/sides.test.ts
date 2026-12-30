/** Whose colour is whose at a table of the server (`TableView.side`): everybody is „the player“, nobody shares a colour. */
import './dom';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ReplaySubject } from 'rxjs';
import type { TableView } from '../../../src/game/online/TableGame';
import { TableServer } from '../../../src/game/online/TableServer';
import { fromSide } from '../../../src/game/base/sides';
import { GoLogic } from '../../../src/game/go/GoLogic';
import { online as airHockey } from '../../../src/game/air-hockey/online';
import { online as tableTennis } from '../../../src/game/table-tennis/online';
import * as games from '../logic/online-games';
import { until } from './app';

function sit(game: any) {
    const server = new TableServer(game, { private: true, pace: 0.001, turnMs: 60_000_000 });
    const people = Array.from({ length: game.seats }, (_, i) => {
        const views: TableView[] = [];
        const session = server.connect({ send: ({ type, payload }) => void (type === 'table:view' && views.push(payload as TableView)) }, { operator: 'o', player: 'p' + i, name: 'P' + i } as never);
        const say = (type: string, payload?: object) => session.receive({ type, payload, id: '1', ts: 0 });
        return { views, say, play: (event: object) => say('table:event', { event }), last: () => views.at(-1)! };
    });
    for (const { say } of people) say('table:join');
    /** Everybody goes, so the table stops its clocks. */
    const close = () => {
        for (const { say } of people) say('table:leave');
        server.dispose();
    };
    return { close, people };
}

test('at every table each player has another side', async (t) => {
    for (const game of [...Object.values(games), airHockey, tableTennis] as any[]) {
        const { close, people } = sit(game);
        t.after(close);
        await until(() => people.every((p) => p.views.length > 0));
        // the server mixes the seats, so only: each side once
        assert.deepEqual(people.map((p) => p.last().side).sort(), Array.from({ length: game.seats }, (_, i) => i), game.id);
    }
});

test('the first move has the black stones; the colours change with a new game', async (t) => {
    const { close, people } = sit(games.go);
    t.after(close);
    await until(() => people.every((p) => p.views.length > 0));
    const black = people.find((p) => p.last().side === 0)!;
    const white = people.find((p) => p !== black)!;
    assert.deepEqual([black.last().turn, white.last().turn], [0, 1]);
    black.play({ type: 'PASS' });
    await until(() => white.last().turn === 0);
    white.play({ type: 'PASS' });
    await until(() => black.last().state !== 'player' && white.last().context.result !== null);
    assert.deepEqual([black.last().side, white.last().side], [0, 1], 'nobody changes colour during a game');
    for (const p of people) p.play({ type: 'NEW_GAME', level: 'easy' });
    await until(() => white.last().context.result === null);
    assert.deepEqual([black.last().side, white.last().side, white.last().turn], [1, 0, 0]);
});

test('a game hears its side before the change it comes with', () => {
    const logic = new GoLogic();
    const views$ = new ReplaySubject<TableView>();
    const heard: string[] = [];
    logic.joinTable({ names: [], views$, messages$: views$ as never, send() {}, restart() {}, tell() {} });
    logic.side$.subscribe((side) => heard.push('side ' + side));
    logic.on$('started').subscribe(() => heard.push('started ' + logic.side));
    logic.start({});
    const view = { state: 'player', context: {}, events: [{ type: 'started', level: 'easy' }], turn: 0 };
    views$.next({ ...view, side: 1 });
    views$.next({ ...view, events: [] }); // a change made up on the way says nothing about sides
    views$.next({ ...view, side: 0 });
    assert.deepEqual(heard, ['side 0', 'side 1', 'started 1', 'side 0', 'started 0']);
    logic.destroy();
    assert.deepEqual(fromSide(['red', 'blue', 'green', 'yellow'], 3), ['yellow', 'red', 'blue', 'green']);
});
