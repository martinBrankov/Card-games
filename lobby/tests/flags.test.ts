/**
 * Tests of the feature flags (shared/flags.ts): the rules that the pages, the backoffice and the servers share.
 * Run by `node lobby/check.mjs`, like lobby.test.ts.
 */
import published from '../../shared/flags.json';
import lobby from '../data/lobby.json';
import { GAMES } from '@app/core/game/catalog';
import { FEATURE_IDS, FEATURES, featuresFor, groupsOf, isOn, parseFlags, pickFeatures, skinFor, withCategories, type FlagsConfig } from '../../shared/flags';

function assert(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

function equal<T>(actual: T, expected: T, message: string): void {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    assert(a === e, `${message}: got ${a}, expected ${e}`);
}

/** Ads on for everyone, off for „VIP“, on for „Тестери“. */
const SAMPLE: FlagsConfig = parseFlags({
    flags: { ads: { all: true, groups: { vip: false, testers: true } } },
    groups: {
        vip: { name: 'VIP', members: ['Martin', 'Иван_2'] },
        testers: { name: 'Тестери', members: ['tester1', 'martin'] },
    },
});

export const TESTS: [string, () => void][] = [
    ['flags: the published file is valid and has every flag of the code', () => {
        equal(parseFlags(published), published as FlagsConfig, 'parseFlags keeps the published file as it is');
        for (const id of FEATURE_IDS) assert(Object.hasOwn(published.flags, id), `flags.json has no entry for "${id}"`);
    }],
    ['flags: no entry → the default of the code, for everyone', () => {
        equal(featuresFor(parseFlags({}), 'anyone'), { multiplayer: true, ads: FEATURES.ads.default, coins: false }, 'empty file');
        equal(featuresFor(parseFlags('nonsense'), null), { multiplayer: true, ads: FEATURES.ads.default, coins: false }, 'not an object');
    }],
    ['flags: the value for everyone applies to guests and to players outside every group', () => {
        assert(isOn(SAMPLE, 'ads', null), 'guest');
        assert(isOn(SAMPLE, 'ads', 'someone'), 'player in no group');
        const off = parseFlags({ flags: { ads: { all: false, groups: {} } } });
        assert(!isOn(off, 'ads', 'someone'), 'off for everyone');
    }],
    ['flags: a group overrides everyone; names match without letter case; off wins between groups', () => {
        assert(!isOn(SAMPLE, 'ads', 'иван_2'), 'VIP member, other case');
        assert(!isOn(SAMPLE, 'ads', '  MARTIN '), 'in VIP (off) and testers (on): off wins');
        assert(isOn(SAMPLE, 'ads', 'Tester1'), 'testers only');
        equal(groupsOf(SAMPLE, 'martin'), ['vip', 'testers'], 'groups of a player');
        const onForTesters = parseFlags({ flags: { ads: { all: false, groups: { t: true } } }, groups: { t: { name: 'T', members: ['abc'] } } });
        assert(isOn(onForTesters, 'ads', 'ABC') && !isOn(onForTesters, 'ads', 'abd'), 'on only for a group');
    }],
    ['flags: malformed data is dropped, never thrown', () => {
        const parsed = parseFlags({
            flags: { ads: { all: 'yes', groups: { gone: false, vip: 'no', constructor: true } }, 'Bad Id': { all: false } },
            groups: {
                vip: { name: '  VIP ', members: ['ok_1', 'OK_1', 'x', 'имейл@поща.бг', 42, ' spaced '] },
                constructor: { name: 'proto' },
                empty: { name: '   ', members: [] },
            },
        });
        equal(parsed.groups, { vip: { name: 'VIP', members: ['ok_1', 'spaced'] }, constructor: { name: 'proto', members: [] } }, 'groups');
        equal(parsed.flags, { ads: { all: true, groups: { constructor: true }, categories: {}, games: {} } }, 'flags: default for a bad value, only known groups');
        const values = parseFlags({ flags: { ads: { all: true, categories: { kids: false, 'Bad': false, x: 'no' }, games: { '358': false, 'a b': true } } },
            categoryOf: { balloons: 'kids', bad: 'Not An Id', 'x y': 'kids' } });
        equal(values.flags.ads, { all: true, groups: {}, categories: { kids: false }, games: { '358': false } }, 'categories and games: valid ids, true / false');
        equal(values.categoryOf, { balloons: 'kids' }, 'categoryOf: valid pairs');
        const proto = parseFlags(JSON.parse('{"groups":{"__proto__":{"name":"x","members":["abc"]}},"flags":{"__proto__":{"all":false}}}'));
        equal(proto, { flags: {}, groups: {} }, '__proto__ from JSON is dropped');
        equal(groupsOf(parseFlags({ groups: {} }), 'constructor'), [], 'no inherited groups');
    }],
    ['flags: all games at once, a lobby category, a single game; the game replaces its category; off wins over groups', () => {
        const config = withCategories(parseFlags({
            flags: { ads: { all: true, groups: { testers: true }, categories: { kids: false, casino: false }, games: { roulette: true, chess: false } } },
            groups: { testers: { name: 'Тестери', members: ['tester1'] } },
        }), lobby, GAMES.map((g) => g.id));
        assert(isOn(config, 'ads', 'someone', 'belot'), 'a game without its own value: all');
        assert(isOn(config, 'ads', 'someone', null), 'outside a game: all');
        assert(!isOn(config, 'ads', 'someone', 'balloons'), 'kids category off');
        assert(!isOn(config, 'ads', 'tester1', 'balloons'), 'kids off even for a group that has it on');
        assert(!isOn(config, 'ads', 'someone', 'chess'), 'a single game off');
        assert(!isOn(config, 'ads', 'someone', 'blackjack') && isOn(config, 'ads', 'someone', 'roulette'), 'casino off, roulette on: the game replaces its category');
        const offForAll = parseFlags({ flags: { ads: { all: false, groups: {}, categories: {}, games: { belot: true } } } });
        assert(isOn(offForAll, 'ads', null, 'belot') && !isOn(offForAll, 'ads', null, 'santase'), 'off for all, on in one game');
    }],
    ['flags: the categories of the games come from the lobby; games it does not list go to its rest category', () => {
        const map = withCategories(parseFlags({}), lobby, ['not-listed']).categoryOf!;
        equal(map.balloons, 'kids', 'a listed game');
        equal(map['not-listed'], lobby.categories.find((c) => 'rest' in c && c.rest)!.id, 'an unlisted game');
        for (const game of GAMES) assert(map[game.id], `${game.id} has a category`);
        const kids = lobby.categories.find((c) => c.id === 'kids')!.games.map((g) => g.id);
        for (const id of kids) assert(!featuresFor(withCategories(parseFlags(published), lobby), 'anyone', id).ads, `no ads in ${id} (published flags)`);
    }],
    ['skins: the game`s own, else its category`s, else the one for all; Emerald without a choice', () => {
        const read = (skins: unknown) => withCategories(parseFlags({ skins }), lobby);
        for (const wrong of [undefined, null, [], 'glass', { all: 'gold' }, { games: { belot: 'toString' } }]) {
            equal(parseFlags({ skins: wrong }).skins, undefined, 'nothing usable: ' + JSON.stringify(wrong));
            equal(skinFor(read(wrong), 'belot'), 'emerald', 'the default');
        }
        const config = read({ all: 'glass', categories: { cards: 'classic' }, games: { belot: 'emerald', 'Bad Id': 'glass' } });
        equal(skinFor(config, 'belot'), 'emerald', 'its own');
        equal(skinFor(config, 'santase'), 'classic', 'its category');
        equal(skinFor(config, 'chess'), 'glass', 'all');
        equal(skinFor(config, null), 'glass', 'no game');
        equal(parseFlags(JSON.parse(JSON.stringify(config))).skins, { all: 'glass', categories: { cards: 'classic' }, games: { belot: 'emerald' } }, 'survives JSON');
    }],
    ['flags: a server answer keeps only known flags with true / false', () => {
        equal(pickFeatures({ ads: false, other: true }), { ads: false }, 'known flag');
        equal(pickFeatures({ ads: 'false' }), {}, 'not a boolean');
        equal(pickFeatures(null), {}, 'nothing');
    }],
];
