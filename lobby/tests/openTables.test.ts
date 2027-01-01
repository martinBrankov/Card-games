/**
 * Tests of the unfinished online games of a browser (shared/openTables.ts): what is asked, kept and forgotten.
 * Run by `node lobby/check.mjs`, like lobby.test.ts.
 */
import { isGameServer } from '../../shared/gameServers';
import { keepTable, openTables } from '../../shared/openTables';

function equal(actual: unknown, expected: unknown, message: string): void {
    const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
    if (a !== e) throw new Error(`${message}: got ${a}, expected ${e}`);
}

const PAGE = 'https://gamuko.com/lobby/';
const API = 'https://api.gamuko.com/';
const table = (game: string, server = 'wss://api.gamuko.com/games/' + game, site = 'https://gamuko.com') =>
    `${site}/play.html?game=${game}&server=${encodeURIComponent(server)}`;

/** Runs with an own storage and scripted answers of the server; gives what was asked. */
async function browser(answer: (url: string) => Response, run: (asked: string[]) => Promise<void>): Promise<void> {
    const g = globalThis as Record<string, unknown>;
    const before = { localStorage: Object.getOwnPropertyDescriptor(g, 'localStorage'), fetch: Object.getOwnPropertyDescriptor(g, 'fetch') };
    const kept = new Map<string, string>();
    const asked: string[] = [];
    const set = (name: string, value: unknown) => Object.defineProperty(g, name, { value, configurable: true, writable: true });
    set('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => kept.set(k, v) });
    set('fetch', async (url: string) => (asked.push(url), answer(url)));
    try {
        await run(asked);
    } finally {
        for (const [name, was] of Object.entries(before)) {
            if (was) Object.defineProperty(g, name, was);
            else delete g[name];
        }
    }
}

export const TESTS: [string, () => Promise<void>][] = [
    ['the servers of the games: ours, with their slots, and nobody else`s', async () => {
        for (const url of ['wss://api.gamuko.com/games/chess', 'https://api.gamuko.com/s92/games/chess?watch', 'wss://fsn1-a1b2.rt.gamuko.com/s93/games/chess'])
            equal(isGameServer(url, 'chess'), true, url);
        equal(isGameServer('https://api.gamuko.com/s92/games/chess/enter#ticket', undefined, true), true, 'the page that takes a ticket');
        for (const url of ['wss://api.gamuko.com/s92/games/belot', 'wss://rt.gamuko.com.evil.com/games/chess', 'wss://evil.com/api.gamuko.com/games/chess', 'https://gamuko.com/games/chess', 'https://api.gamuko.com/s92/games/chess/enter', 'javascript:alert(1)', ''])
            equal(isGameServer(url, 'chess'), false, url);
        await browser(() => Response.json({ table: { left: 1, opponents: [] } }), async (asked) => {
            keepTable('chess', table('chess', 'wss://api.gamuko.com/s93/games/chess'));
            equal((await openTables(API, PAGE)).length, 1, 'a table on an instance');
            equal(asked, ['https://api.gamuko.com/s93/games/chess'], 'asked where it is');
        });
    }],
    ['open tables: a game that goes on is offered, one that is over is forgotten', async () => {
        const tables: Record<string, unknown> = { chess: { left: 12000, opponents: ['Мира'] }, ludo: null };
        await browser((url) => Response.json({ table: tables[url.split('/').at(-1)!] }), async (asked) => {
            for (const game of ['chess', 'ludo']) keepTable(game, table(game));
            equal(await openTables(API, PAGE), [{ game: 'chess', url: table('chess'), left: 12000, opponents: ['Мира'] }], 'only chess goes on');
            equal(asked, [API + 'games/chess', API + 'games/ludo'], 'both are asked');
            await openTables(API, PAGE);
            equal(asked.length, 3, 'ludo is not asked again');
        });
    }],
    ['open tables: without an answer the game is kept', async () => {
        let down = true;
        await browser(() => (down ? new Response('', { status: 502 }) : Response.json({ table: { left: null } })), async () => {
            keepTable('chess', table('chess'));
            equal(await openTables(API, PAGE), [], 'nothing to offer now');
            down = false;
            equal((await openTables(API, PAGE)).length, 1, 'offered once the server answers');
        });
    }],
    ['open tables: addresses of other sites and servers are never asked', async () => {
        await browser(() => Response.json({ table: { left: 1 } }), async (asked) => {
            keepTable('chess', table('chess', 'wss://other.example/games/chess'));
            keepTable('ludo', table('ludo', undefined, 'https://other.example'));
            keepTable('go', 'nonsense');
            equal(await openTables(API, PAGE), [], 'none is offered');
            equal(asked, [], 'none is asked');
        });
    }],
];
