/**
 * Tests of the global limits (shared/siteRules.ts) and of the operator layers of the flags (shared/flags.ts `extra`,
 * `forOperator`): what the backoffice's global settings switch off for an operator never reaches its lobby, its games
 * or its flags. Run by `node lobby/check.mjs`.
 */
import { featuresFor, forOperator, isOn, parseFlags } from '../../shared/flags';
import { bannedGames, categoryMap, gameAllowed, operatorView, parseRules, type RuleLobby } from '../../shared/siteRules';

function assert(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

function equal<T>(actual: T, expected: T, message: string): void {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    assert(a === e, `${message}: got ${a}, expected ${e}`);
}

const TEMPLATE: RuleLobby = {
    categories: [
        { id: 'cards', name: 'Карти', games: [{ id: 'belot' }, { id: 'santase' }] },
        { id: 'kids', name: 'Деца', games: [{ id: 'maze' }] },
        { id: 'more', name: 'Други', rest: true, games: [{ id: 'chess' }] },
    ],
    spotlight: { games: ['belot', 'maze', 'chess'] },
};
const CATALOG = ['belot', 'santase', 'maze', 'chess', 'go'];
const categoryOf = categoryMap(TEMPLATE, CATALOG);

export const TESTS: [string, () => void][] = [
    ['rules: a game or a category off for all, with exceptions for single operators', () => {
        const rules = parseRules({
            games: { belot: { all: false, operators: { gamuko: true } }, santase: { all: true, operators: { gogamuko: false } } },
            categories: { kids: { all: true, operators: { gogamuko: false } } },
        });
        assert(gameAllowed(rules, 'gamuko', 'belot', categoryOf), 'belot: on for gamuko by its exception');
        assert(!gameAllowed(rules, 'gogamuko', 'belot', categoryOf), 'belot: off for everyone else');
        assert(gameAllowed(rules, 'gamuko', 'santase', categoryOf) && !gameAllowed(rules, 'gogamuko', 'santase', categoryOf), 'santase');
        assert(!gameAllowed(rules, 'gogamuko', 'maze', categoryOf), 'the kids category takes its games along');
        equal(bannedGames(rules, 'gogamuko', CATALOG, categoryOf), ['belot', 'santase', 'maze'], 'banned for gogamuko');
        equal(bannedGames(rules, 'gamuko', CATALOG, categoryOf), [], 'nothing banned for gamuko');
        equal(categoryOf.go, 'more', 'a game the lobby does not list is in the rest category');
    }],
    ['rules: untrusted JSON; rules that change nothing are dropped', () => {
        const rules = parseRules({ games: { belot: { all: true, operators: {} }, 'Bad Id!': { all: false }, chess: 'x', go: { all: false, operators: { x: 'no' } } }, other: 1 });
        equal(rules, { games: { go: { all: false, operators: {} } }, categories: {} }, 'parsed');
        equal(parseRules(null), { games: {}, categories: {} }, 'nothing');
    }],
    ['rules: the operator\'s lobby hides what is off for it, also games it does not list and the spotlight', () => {
        const rules = parseRules({ games: { go: { all: false, operators: {} }, belot: { all: true, operators: { gogamuko: false } } }, categories: { kids: { all: false, operators: {} } } });
        const view = operatorView(TEMPLATE, rules, 'gogamuko', categoryOf, CATALOG);
        equal(view.categories.map((c) => [c.id, !!c.hidden, c.games.filter((g) => g.hidden).map((g) => g.id)]),
            [['cards', false, ['belot']], ['kids', true, ['maze']], ['more', false, ['go']]], 'hidden');
        equal(view.spotlight?.games, ['chess'], 'spotlight');
        equal(TEMPLATE.categories[0].games, [{ id: 'belot' }, { id: 'santase' }], 'the configuration itself is unchanged');
    }],
    ['flags: the global flags limit an operator\'s own; exceptions by operator', () => {
        const global = parseFlags({
            flags: { ads: { all: true, categories: { kids: false }, operators: { gogamuko: false } } },
            groups: { vip: { name: 'VIP', members: ['Martin'] } },
        });
        equal(global.flags.ads.operators, { gogamuko: false }, 'operators parsed');
        const own = parseFlags({ flags: { ads: { all: true, games: { chess: false } } }, groups: {} });
        const gamuko = { ...own, categoryOf, extra: [forOperator(global, 'gamuko')] };
        const gogamuko = { ...own, categoryOf, extra: [forOperator(global, 'gogamuko')] };
        assert(isOn(gamuko, 'ads', 'ivan', 'belot'), 'gamuko: ads on in belot');
        assert(!isOn(gamuko, 'ads', 'ivan', 'maze'), 'gamuko: global kids off');
        assert(!isOn(gamuko, 'ads', 'ivan', 'chess'), 'gamuko: its own chess off');
        assert(!isOn(gogamuko, 'ads', 'ivan', 'belot'), 'gogamuko: off globally, its own on cannot switch it on');
        equal(featuresFor(gogamuko, null, null), { multiplayer: true, ads: false, coins: false }, 'features');
        const served = parseFlags(JSON.parse(JSON.stringify(gamuko)));
        assert(served.extra?.length === 1 && !isOn(served, 'ads', null, 'maze'), 'the layers survive JSON (the server sends them)');
    }],
];
