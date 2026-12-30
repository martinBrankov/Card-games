/**
 * A game server for `watch.py`: at every address `/games/<game>?watch` simulated people play the game in its own tempo,
 * and whoever connects watches the first of them (or the one whose number is the code's last figure less 5). Any code opens the table, except one that a player's page has got:
 * without `?watch` the page plays itself, with simulated people in the other seats. PLAYERS=2: so many at each table.
 */
import { createServer } from 'node:http';
import { acceptUpgrade } from '../../../../server/associations/ws';
import type { LocalServer, ServerPeer } from '../../../src/game/base/GameNetwork';
import { BelotServer } from '../../../src/game/belot/server';
import { chooseCall, chooseCard } from '../../../src/game/belot/bot';
import { ChessServer } from '../../../src/game/chess/server';
import { legalMoves } from '../../../src/game/chess/rules';
import { online as airHockey } from '../../../src/game/air-hockey/online';
import { online as tableTennis } from '../../../src/game/table-tennis/online';
import { TableServer } from '../../../src/game/online/TableServer';
import type { TableGame } from '../../../src/game/online/TableGame';
import * as games from './online-games';
import { SHARED, TRIES, leaf, shuffled } from './online-people';

type Watched = LocalServer & { watch(code: string, peer: ServerPeer): { close(): void } | null };
/** A person thinks this long, ms. */
const THINKS = 700;
/** How many sit at a common table; by default everybody the game has a place for. */
const PLAYERS = Number(process.env.PLAYERS) || undefined;
const NAMES = ['Мартин', 'Елица', 'Стоян', 'Надя'];
const tables = Object.fromEntries([...Object.values(games), airHockey, tableTennis].map((game) => [game.id, game])) as unknown as Record<string, TableGame & { rules: any }>;

function seat(server: Watched, i: number, act: (type: string, payload: any, send: (type: string, payload?: object) => void) => void): void {
    const session = server.connect({ send: ({ type, payload }) => setTimeout(() => act(type, payload, send)) }, { operator: 'o', player: 'p' + i, name: NAMES[i] } as never);
    const send = (type: string, payload?: object) => session.receive({ type, payload, id: '1', ts: 0 });
    send(server instanceof ChessServer ? 'chess:join' : server instanceof BelotServer ? 'belot:join' : 'table:join');
}

const engine = (id: string): Watched => (id === 'chess' ? new ChessServer() : id === 'belot' ? new BelotServer() : new TableServer(tables[id], { private: true, players: PLAYERS }));

/** A new table with people who play; resolves with the link of the first one. `from` 1: the first seat is somebody else's. */
function open(id: string, server = engine(id), from = 0): Promise<{ server: Watched; codes: string[] }> {
    return new Promise((resolve) => {
        const game = tables[id];
        const machine = game?.rules && game.rules.logic().definition;
        const people = id === 'chess' ? 2 : id === 'belot' ? 4 : Math.max(game.minSeats ?? game.seats, PLAYERS ?? game.seats);
        const codes: string[] = [];
        for (let i = from; i < people; i++) {
            let last = 0;
            let shared = false;
            seat(server, i, (type, payload, send) => {
                if (type === 'match:found') send('match:answer', { yes: true });
                if (type === 'table:ask') send('table:answer', { yes: true });
                if (type === 'watch:shared' && payload.code) {
                    codes[i] = payload.code;
                    return codes.filter(Boolean).length === people && resolve({ server, codes });
                }
                if (!payload || !type.endsWith(':view')) return;
                if (!shared) {
                    shared = true;
                    send('watch:share');
                }
                const mark = ++last;
                setTimeout(() => {
                    if (mark !== last) return;
                    if (type === 'chess:view') {
                        const { context, revision } = payload;
                        const [move] = shuffled(context.position.turn === context.rules.playerColor ? legalMoves(context.position) : []);
                        if (move) send('chess:move', { from: move.from, to: move.to, promotion: move.promotion, revision });
                    } else if (type === 'belot:view') {
                        const { revision } = payload;
                        const state = { ...payload, seat: 'south' };
                        if (payload.phase === 'handOver') send('belot:next', { revision });
                        else if (payload.turn !== 'south') return;
                        else if (payload.phase === 'bidding') send('belot:bid', { revision, call: chooseCall({ ...state, legal: payload.bids }) });
                        else send('belot:play', { revision, card: chooseCard({ ...state, legal: payload.playable }) });
                    } else if (machine) {
                        const view = payload;
                        if (view.waiting || view.until) return;
                        const snapshot = machine.resolveState({ value: view.state, context: { random: Math.random, shuffle: (c: any) => c, ...view.context } });
                        const solo = game.rules.solo && snapshot.hasTag(game.rules.solo.tag);
                        const tries = view.turn === 0 || solo ? shuffled(TRIES[id]?.(view.context, leaf(view.state)) ?? []) : view.turn === null ? SHARED.map((t) => ({ type: t })) : [];
                        const event = tries.find((e) => snapshot.can(e));
                        if (event) send('table:event', { event });
                    }
                }, THINKS);
            });
        }
    });
}

const http = createServer((_, res) => res.end(JSON.stringify(['chess', 'belot', ...Object.keys(tables)])));
const opened = new Map<string, ReturnType<typeof open>>();
/** The servers where a page plays. */
const played: Watched[] = [];
http.on('upgrade', (req, socket) => {
    const [, id, watch] = /^\/games\/([\w-]+)(\?watch)?$/.exec(req.url ?? '') ?? [];
    if (!id || (!tables[id] && id !== 'chess' && id !== 'belot')) return socket.destroy();
    const ws = acceptUpgrade(req, socket, { maxMessage: 64_000, heartbeat: 25_000 });
    if (!ws) return;
    if (!watch) {
        const server = engine(id);
        played.push(server);
        const session = server.connect({ send: (frame) => ws.send(JSON.stringify(frame)) }, { operator: 'o', player: 'page', name: NAMES[0] } as never);
        ws.onMessage((text) => session.receive(JSON.parse(text)));
        ws.onClose(() => session.close());
        void open(id, server, 1);
        return;
    }
    let joined = false;
    ws.onMessage(async (text) => {
        // whoever watches says one thing: the code
        if (joined) return ws.close(1008, 'Only watching');
        joined = true;
        const peer = { send: (frame: object) => ws.send(JSON.stringify(frame)) };
        const own = JSON.parse(text).payload.code;
        for (const server of played) {
            const show = server.watch(own, peer);
            if (show) return ws.onClose(() => show.close());
        }
        if (!opened.has(id)) opened.set(id, open(id));
        const { server, codes } = await opened.get(id)!;
        const show = server.watch(codes[(Number(own.at(-1)) - 5) % codes.length] ?? codes[0], peer);
        ws.onClose(() => show?.close());
    });
});
http.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => console.log('port ' + (http.address() as { port: number }).port));
