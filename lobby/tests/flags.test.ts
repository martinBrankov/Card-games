/**
 * Tests of the feature flags (shared/flags.ts): the rules that the pages, the backoffice and the servers share.
 * Run by `node lobby/check.mjs`, like lobby.test.ts.
 */
import published from '../../shared/flags.json';
import { FEATURE_IDS, FEATURES, featuresFor, groupsOf, isOn, parseFlags, pickFeatures, type FlagsConfig } from '../../shared/flags';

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
        equal(featuresFor(parseFlags({}), 'anyone'), { ads: FEATURES.ads.default }, 'empty file');
        equal(featuresFor(parseFlags('nonsense'), null), { ads: FEATURES.ads.default }, 'not an object');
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
        equal(parsed.flags, { ads: { all: true, groups: { constructor: true } } }, 'flags: default for a bad value, only known groups');
        const proto = parseFlags(JSON.parse('{"groups":{"__proto__":{"name":"x","members":["abc"]}},"flags":{"__proto__":{"all":false}}}'));
        equal(proto, { flags: {}, groups: {} }, '__proto__ from JSON is dropped');
        equal(groupsOf(parseFlags({ groups: {} }), 'constructor'), [], 'no inherited groups');
    }],
    ['flags: a server answer keeps only known flags with true / false', () => {
        equal(pickFeatures({ ads: false, other: true }), { ads: false }, 'known flag');
        equal(pickFeatures({ ads: 'false' }), {}, 'not a boolean');
        equal(pickFeatures(null), {}, 'nothing');
    }],
];
