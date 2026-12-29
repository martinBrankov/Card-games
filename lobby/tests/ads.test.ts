/** Where the lobby shows Google's ads (model/ads.ts). Run by `node lobby/check.mjs`. */
import { chooseGoogle, defaultHouseAds, validHouseAds } from '../../shared/houseAds';
import adsJson from '../data/ads.json';
import { adsMode, planAds } from '../src/model/ads';

function equal<T>(actual: T, expected: T, message: string): void {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    if (a !== e) throw new Error(`${message}: got ${a}, expected ${e}`);
}

const plan = (...kinds: string[]) => planAds(kinds, (kind) => kind !== 'kids').map((ad) => `${ad.place}${ad.after}`);

export const TESTS: [string, () => void][] = [
    ['ads: „Всички“ has one on top, at most two between the kinds and one at the foot', () => {
        equal(plan('cards', 'puzzles', 'board', 'adventures', 'physics', 'build', 'kids', 'more'), ['top-1', 'between0', 'between2', 'bottom7'], 'the lobby');
    }],
    ['ads: none beside the children\'s games', () => {
        equal(plan('kids'), [], 'the kids tab');
        equal(plan('kids', 'cards', 'board'), ['between1', 'bottom2'], 'kids first');
        equal(plan('cards', 'kids'), ['top-1'], 'kids last');
        equal(plan(), [], 'no games');
    }],
    ['ads: a tab of one kind has the top and the foot', () => equal(plan('cards'), ['top-1', 'bottom0'], 'cards')],
    ['ads: the flag, ?ads= and automated browsers', () => {
        const page = { allowed: true, client: 'ca-pub-1', automated: false };
        equal(adsMode('', page), 'live', 'a visitor');
        equal(adsMode('?ads=test', { ...page, client: '', automated: true }), 'test', 'test boxes');
        equal(adsMode('?ads=off', page), 'off', 'asked off');
        equal(adsMode('?ads=test', { ...page, allowed: false }), 'off', 'the flag wins');
        equal(adsMode('', { ...page, automated: true }), 'off', 'a program');
        equal(adsMode('', { ...page, client: '' }), 'house', 'no account');
    }],
    ['ads: per-placement split and validated sponsor data', () => {
        const config = defaultHouseAds();
        equal(validHouseAds(config), true, 'default campaign');
        equal(Array.from({ length: 100 }, (_, i) => chooseGoogle(config.googlePercent, true, i / 100)).filter(Boolean).length, 90, '90:10');
        equal(chooseGoogle(0, true, 0), false, 'house only');
        equal(chooseGoogle(100, true, .999), true, 'always try Google');
        equal(chooseGoogle(10, false, .99), true, 'no active sponsors');
        equal(validHouseAds({ ...config, googlePercent: -1 }), false, 'bad split');
        equal(validHouseAds({ ...config, sites: [{ ...config.sites[0], image: 'data:text/html,test' }] }), false, 'bad image');
    }],
    ['ads: ads.json holds the ids of ad units', () => {
        for (const [place, slot] of Object.entries(adsJson.slots)) if (!/^\d*$/.test(slot)) throw new Error(`${place}: "${slot}" is not a data-ad-slot`);
    }],
];
