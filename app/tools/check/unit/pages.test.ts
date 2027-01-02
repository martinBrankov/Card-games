/** What play.html decides before a game starts: who plays, which features, the ads, the online game, the look. */
import './dom';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { NativeAds } from '../../../src/core/ads/NativeAds';
import { GoogleAds } from '../../../src/core/ads/GoogleAds';
import { markAd } from '../../../src/core/ads/HouseBreak';
import { sideAdSize } from '../../../src/core/ads/SideAd';
import { actionBreak, atServer, dialogBreak } from '../../../src/core/ads/roundBreaks';
import { pageLook, savedGlassStyles } from '../../../src/core/pageLook';
import { groupFor } from '../../../src/core/cardTable';
import { previewSkin } from '../../../../shared/gameSkin';
import { fetchFlags, loadFeatures, loadSkin } from '../../../src/featureFlags';
import { offersOnline } from '../../../src/onlinePlay';
import { gameHidden, hiddenIn } from '../../../src/hiddenGames';
import { currentPlayer, requirePlayer } from '../../../src/playerAccess';
import { parseFlags } from '../../../../shared/flags';
import { liveSetting, playsOnline, readsLiveSettings } from '../../../../shared/siteApi';
import { sleep, until } from './app';
import { page, visit, type FakeElement } from './dom';

type Answer = unknown | (() => unknown);
let answers: Record<string, Answer> = {};
let asked: string[] = [];
const real = { fetch: globalThis.fetch, setInterval: globalThis.setInterval, BroadcastChannel: globalThis.BroadcastChannel };

/** The answer of the first address of `answers` that the asked one starts with; none = the server is down. */
beforeEach(() => {
    asked = [];
    answers = {};
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    globalThis.fetch = (async (input: URL | string) => {
        const url = String(input);
        asked.push(url);
        const key = Object.keys(answers).find((k) => url.startsWith(k));
        if (!key) throw new TypeError('Failed to fetch');
        const answer = answers[key];
        return typeof answer === 'number' ? new Response('', { status: answer }) : new Response(typeof answer === 'string' ? answer : JSON.stringify(answer));
    }) as never;
});
afterEach(() => {
    globalThis.fetch = real.fetch;
    globalThis.setInterval = real.setInterval;
    globalThis.BroadcastChannel = real.BroadcastChannel;
    (globalThis as { __DEV__?: boolean }).__DEV__ = true;
    page.document.body.children = [];
    page.document.head.children = [];
    delete (globalThis as { adsbygoogle?: unknown }).adsbygoogle;
    visit('https://test.local/play.html');
});

const flags = (ads: object) => ({ flags: { ads: { all: true, groups: {}, categories: {}, games: {}, ...ads } }, groups: {} });

test('live settings are read only on the published site; anything but an object is no answer', async () => {
    assert.ok(readsLiveSettings('gamuko.com') && readsLiveSettings('admin.gamuko.com') && readsLiveSettings('martinbrankov.github.io'));
    assert.ok(!readsLiveSettings('localhost') && !readsLiveSettings('evilgamuko.com') && !readsLiveSettings('gamuko.com.evil.example'));
    assert.ok(playsOnline('gamuko.com') && !playsOnline('martinbrankov.github.io'));
    assert.equal(await liveSetting('flags'), null);
    assert.deepEqual(asked, []);
    visit('https://gamuko.com/play.html');
    for (const wrong of [[1], 'null', '"x"', '<html>', 500]) {
        answers = { 'https://api.gamuko.com/site/flags.json': wrong };
        assert.equal(await liveSetting('flags'), null, String(wrong));
    }
});

test('flags: the live ones, else the file of the site, else the copy in the page', async () => {
    visit('https://gamuko.com/play.html');
    answers = { 'https://api.gamuko.com/site/flags.json': flags({ all: false }), 'https://gamuko.com/flags.json': flags({ all: true }) };
    assert.equal((await fetchFlags()).flags.ads.all, false);
    answers = { 'https://gamuko.com/flags.json': flags({ all: false }) };
    assert.equal((await fetchFlags()).flags.ads.all, false);
    answers = {};
    assert.equal(typeof (await fetchFlags()).flags.ads.all, 'boolean');
});

test('features: the game wins over its kind; the account server has the last word, unless it is down', async () => {
    const config = Promise.resolve(parseFlags(flags({ categories: { kids: false }, games: { maze: true } })));
    assert.equal((await loadFeatures(null, config, 'balloons')).ads, false, 'a children`s game');
    assert.equal((await loadFeatures(null, config, 'maze')).ads, true, 'its own value');
    assert.equal((await loadFeatures(null, config, 'chess')).ads, true);
    const player = { name: 'Мартин', auth: 'server' as const, lobby: new URL('https://test.local/lobby/') };
    assert.equal((await loadFeatures(player, config, 'chess')).ads, true, 'the service is down');
    answers = { 'https://test.local/lobby/auth/flags?game=chess': { ads: false, unknown: true } };
    assert.deepEqual(await loadFeatures(player, config, 'chess'), { multiplayer: true, ads: false, coins: false });
});

test('a game hidden in the lobby does not open by its address; a table of the platform does', async () => {
    const lobby = { categories: [{ id: 'casino', hidden: true, games: [{ id: 'slots' }] }, { id: 'cards', games: [{ id: 'belot' }, { id: 'war', hidden: true }] }] };
    assert.deepEqual(['slots', 'roulette', 'war', 'belot', 'chess', 'nothing'].map((id) => hiddenIn(lobby, id)), [true, true, true, false, false, false], 'roulette: not listed yet, its kind is hidden');
    assert.equal(hiddenIn(null, 'slots'), false);
    visit('https://gamuko.com/play.html?game=slots');
    answers = { 'https://api.gamuko.com/site/lobby.json': lobby };
    assert.equal(await gameHidden('slots', new URLSearchParams()), true);
    assert.equal(await gameHidden('slots', new URLSearchParams('server=wss://api.gamuko.com/slots')), true, 'an open server is no ticket');
    assert.equal(await gameHidden('slots', new URLSearchParams('server=wss://api.gamuko.com/games/slots')), false);
});

test('a guest plays without an account, also when the lobby does not answer', async () => {
    const went: URL[] = [];
    for (const answer of [undefined, 404, { auth: 'nobody' }, { auth: 'server' }]) {
        visit('https://test.local/play.html?game=chess');
        (globalThis.location as unknown as { replace(url: URL): void }).replace = (url) => went.push(url);
        answers = answer === undefined ? {} : { 'https://test.local/lobby/version.json': answer, 'https://test.local/lobby/auth/session': 'null' };
        assert.equal(await currentPlayer(), null);
    }
    assert.equal(went.length, 0);
});

test('a page only for players sends a guest to the lobby to sign in and is remembered in this tab only', async () => {
    const went: URL[] = [];
    for (const answer of [undefined, 404, { auth: 'nobody' }, { auth: 'server' }]) {
        visit('https://test.local/play.html?game=chess&v=abc1234');
        (globalThis.location as unknown as { replace(url: URL): void }).replace = (url) => went.push(url);
        answers = answer === undefined ? {} : { 'https://test.local/lobby/version.json': answer, 'https://test.local/lobby/auth/session': 'null' };
        let in_ = false;
        void requirePlayer().then(() => (in_ = true));
        await sleep(10);
        assert.equal(in_, false, 'the game must not start');
    }
    assert.equal(went.length, 4);
    for (const url of went) assert.equal(url.href, 'https://test.local/lobby/?v=abc1234&login=1');
    assert.equal(sessionStorage.getItem('lobby.resume'), 'https://test.local/play.html?game=chess&v=abc1234');
});

test('a signed-in player plays; signing out elsewhere closes the game', async () => {
    let poll!: () => void;
    let tab!: { onmessage?: () => void };
    globalThis.setInterval = ((fn: () => void) => ((poll = fn), 0)) as never;
    globalThis.BroadcastChannel = class { constructor() { tab = this; } } as never;
    const went: URL[] = [];
    (globalThis.location as unknown as { replace(url: URL): void }).replace = (url) => went.push(url);
    answers = { 'https://test.local/lobby/version.json': { auth: 'server' }, 'https://test.local/lobby/auth/session': { name: 'Мартин', stamp: 's1' } };
    const player = await currentPlayer();
    assert.deepEqual([player?.name, player?.auth], ['Мартин', 'server']);
    poll();
    await sleep(5);
    assert.equal(went.length, 0);
    answers['https://test.local/lobby/auth/session'] = { name: 'Мартин', stamp: 's2' };
    tab.onmessage!();
    await sleep(5);
    poll();
    await until(() => went.length > 0);
    await sleep(5);
    assert.equal(went.length, 1, 'leaves once');
});

test('the online game is offered only on gamuko.com, for its games, to accounts of the site and guests', () => {
    const player = { name: 'Мартин', auth: 'supabase' as const, lobby: new URL('https://gamuko.com/lobby/') };
    const none = new URLSearchParams();
    visit('https://gamuko.com/play.html?game=chess');
    assert.equal(offersOnline('chess', player, none), true);
    assert.equal(offersOnline('belot', player, none), true);
    assert.equal(offersOnline('sudoku', player, none), false);
    assert.equal(offersOnline(null, player, none), false);
    assert.equal(offersOnline('chess', null, none), true, 'a guest');
    assert.equal(offersOnline('chess', { ...player, auth: 'local' }, none), false);
    assert.equal(offersOnline('chess', player, new URLSearchParams('server=wss://api.gamuko.com/chess')), false, 'already there');
    visit('https://martinbrankov.github.io/Card-games/play.html');
    assert.equal(offersOnline('chess', player, none), false);
    assert.equal(offersOnline('chess', null, none), false);
});

test('a disabled multiplayer flag bypasses the mode question', () => {
    visit('https://gamuko.com/play.html?game=tabla');
    assert.equal(offersOnline('tabla', { auth:'supabase',name:'Ivan',lobby:new URL('https://gamuko.com/lobby/') },new URLSearchParams(),false),false);
});

test('ads: nothing from Google without an account, for an automated browser, or when the flag is off', async () => {
    const scripts = () => page.document.head.children.length;
    for (const ads of [new GoogleAds(), GoogleAds.forPage({ search: '', automated: true }), GoogleAds.forPage({ search: '?ads=off', automated: false }), GoogleAds.forPage({ allowed: false, search: '?ads=test' })]) {
        assert.equal(ads.enabled, false);
        await ads.preroll();
        ads.next('new');
        ads.sound(false);
    }
    assert.equal(scripts(), 0);
    assert.equal(GoogleAds.forPage({ search: '?ads=test', automated: true }).enabled, true);
});

test('ads in the mobile app: at a break when one is ready, not too often, not among other people; the game goes on after it', async () => {
    const heard: Record<string, () => void> = {};
    const calls: string[] = [];
    const does = (name: string, answer: unknown = undefined) => async () => (calls.push(name), answer);
    (globalThis as { Capacitor?: unknown }).Capacitor = { getPlatform: () => 'android', Plugins: { AdMob: {
        requestConsentInfo: does('consent', { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false }),
        showConsentForm: does('form', { status: 'OBTAINED', canRequestAds: true }),
        initialize: does('init'), setApplicationMuted: does('mute'), prepareInterstitial: does('load'), showInterstitial: does('show'),
        addListener: (event: string, work: () => void) => (heard[event] = work),
    } } };
    const shows = () => calls.filter((c) => c === 'show').length;
    for (const key of ['gamuko.adAt', 'gamuko.adPrepared']) sessionStorage.removeItem(key);
    let sponsors = 0;
    const marks: string[] = [];
    const house = { ready: Promise.resolve(), asksGoogle: () => true, googleShown: () => (marks.push('google'), markAd()), show: () => (sponsors++, Promise.resolve()) };
    const ads = new NativeAds({ client: 'ca-pub-1' }, house);
    ads.frequencyMs = 60;
    const covered: boolean[] = [];
    ads.paused$.subscribe((v) => covered.push(v));
    const before = ads.preroll();
    await until(() => shows() === 1);
    assert.deepEqual(calls.filter((c) => c !== 'mute'), ['consent', 'form', 'init', 'load', 'show'], 'before the game, as on the site');
    heard.interstitialAdDismissed();
    await before;
    await until(() => calls.filter((c) => c === 'load').length === 2);
    await sleep(5);
    ads.next('chess-new');
    assert.equal(shows(), 1, 'too soon');
    await sleep(70);
    ads.next('chess-new', true);
    assert.equal(ads.covering, false, 'others would wait');
    ads.next('chess-new');
    await until(() => shows() === 2);
    assert.equal(ads.covering, true);
    assert.equal(sponsors, 0);
    heard.interstitialAdFailedToShow();
    await until(() => sponsors === 1);
    assert.deepEqual(marks, ['google'], 'ours takes the place of the one that did not come');
    await until(() => !ads.covering);
    assert.equal(covered.at(-1), false);
    delete (globalThis as { Capacitor?: unknown }).Capacitor;
});

test('ads: the game waits for the ad before it, once; a blocked script does not stop it', async () => {
    type Queue = { type?: string; adBreakDone?: (info: object) => void; beforeAd?: () => void }[];
    const queue = () => (globalThis as unknown as { adsbygoogle: Queue }).adsbygoogle;
    const script = () => page.document.head.children.at(-1) as FakeElement & { onload(): void; onerror(): void; src: string };
    const ads = new GoogleAds({ client: 'ca-pub-1' });
    const covered: boolean[] = [];
    ads.paused$.subscribe((v) => covered.push(v));
    let ready = false;
    const waiting = ads.preroll().then(() => (ready = true));
    assert.match(script().src, /adsbygoogle\.js\?client=ca-pub-1$/);
    script().onload();
    await sleep(5);
    assert.equal(ready, false);
    ads.next('during');
    assert.equal(queue().filter((q) => q.type === 'next').length, 0, 'not over another ad');
    queue().find((q) => q.type === 'preroll')!.adBreakDone!({});
    await waiting;
    await ads.preroll();
    assert.equal(queue().filter((q) => q.type === 'preroll').length, 1);
    ads.next('chess-new');
    const next = queue().at(-1)!;
    next.beforeAd!();
    next.adBreakDone!({});
    assert.deepEqual(covered, [false, true, false, true, false]);
    assert.equal(page.document.head.children.length, 1, 'the script is added once');

    const blocked = new GoogleAds({ client: 'ca-pub-2' });
    const free = blocked.preroll();
    script().onerror();
    await free;
});

test('ads: our own takes the place when Google has none, is blocked or is not asked', async () => {
    type Break = { type?: string; adBreakDone?: (info: object) => void; beforeAd?: () => void };
    const last = () => (globalThis as unknown as { adsbygoogle: Break[] }).adsbygoogle.filter((q) => q.type).at(-1)!;
    const script = () => page.document.head.children.at(-1) as FakeElement & { onload(): void; onerror(): void };
    let google = true, shown = 0, marked = 0;
    const house = { ready: Promise.resolve(), asksGoogle: () => google, googleShown: () => void marked++, show: () => (shown++, sleep(5)) };

    const ads = new GoogleAds({ client: 'ca-pub-1' }, house);
    const start = ads.preroll();
    await sleep(1);
    script().onload();
    await sleep(1);
    last().adBreakDone!({ breakStatus: 'noAdPreloaded' });
    await sleep(1);
    assert.deepEqual([shown, ads.covering], [1, true], 'before the game');
    await start;
    assert.equal(ads.covering, false);

    for (const [status, ours] of [['notReady', 1], ['frequencyCapped', 0], ['viewed', 0]] as const) {
        shown = 0;
        ads.next('new');
        if (status === 'viewed') last().beforeAd!();
        last().adBreakDone!({ breakStatus: status });
        assert.equal(shown, ours, status);
        await sleep(10);
        assert.equal(ads.covering, false);
    }
    assert.equal(marked, 1);

    google = false;
    shown = 0;
    ads.next('new');
    assert.equal(shown, 1, 'its own share');
    await sleep(10);

    google = true;
    shown = 0;
    const blocked = new GoogleAds({ client: 'ca-pub-2' }, house);
    const free = blocked.preroll();
    await sleep(1);
    script().onerror();
    await free;
    blocked.next('new');
    await sleep(10);
    assert.equal(shown, 2, 'a blocked script');
    const only = GoogleAds.forPage({ search: '?ads=house', automated: true, house });
    assert.equal(only.enabled, true);
    for (const search of ['', '?ads=off']) assert.equal(GoogleAds.forPage({ search, automated: true, house }).enabled, false);
    assert.equal(GoogleAds.forPage({ allowed: false, search: '?ads=house', house }).enabled, false);
});

test('ads: beside the game the largest size that leaves 150 px to it', () => {
    for (const [width, height, size] of [[559, 892, '300,600'], [424, 720, '160,600'], [495, 640, '300,250'], [495, 280, null], [340, 900, null]] as const) {
        assert.equal(sideAdSize(width, height)?.join() ?? null, size, `${width} x ${height}`);
    }
});

test('ads: offered at the next level, hand or game, not within one and not at a table with people', () => {
    for (const value of ['next', 'new', 'restart', 'continue', 'level:3']) assert.equal(dialogBreak(value), true, value);
    for (const value of ['back', 'rules', 'resume']) assert.equal(dialogBreak(value), false, value);
    for (const id of ['NEXT', 'NEXT_HAND', 'NEW', 'NEW_MATCH']) assert.equal(actionBreak('bricks', id), true, id);
    for (const id of ['RETRY', 'HINT', 'PLAY', undefined, null, { type: 'hint' }]) assert.equal(actionBreak('bricks', id), false, String(id));
    assert.equal(actionBreak('arrow-cube', { type: 'next' }), true);
    for (const id of ['archery', 'darts', 'crossword']) assert.deepEqual([actionBreak(id, 'NEXT'), actionBreak(id, 'NEW')], [false, true], id);
    assert.deepEqual(['', '?server=demo', '?server=wss%3A%2F%2Fapi.gamuko.com%2Fgames%2Fchess'].map(atServer), [false, false, true]);
});

test('the skin: the backoffice`s choice for the game or its kind; the address previews another', async () => {
    const config = Promise.resolve(parseFlags({ skins: { all: 'classic', categories: { kids: 'glass' }, games: { chess: 'emerald' } } }));
    assert.deepEqual(await Promise.all(['chess', 'maze', 'belot'].map((id) => loadSkin(config, id))), ['emerald', 'glass', 'classic']);
    const asks = (query: string) => previewSkin(new URLSearchParams(query));
    assert.deepEqual(['', 'skin=gold', 'skin=glass', 'table=original', 'table=original&skin=glass'].map(asks), [null, null, 'glass', 'classic', 'glass']);
});

test('the look: the table of the game wins, then glass where it is the skin, else classic; a broken preset is the default', () => {
    const table = { palette: groupFor('chess') } as never;
    assert.equal(pageLook('chess', table).table, table);
    assert.equal(pageLook('chess', null).glass, null);
    localStorage.setItem('gamuko.gameSkin', 'glass'); // the lobby's old choice counts no more
    assert.equal(pageLook('chess', null, 'classic').glass, null);
    localStorage.removeItem('gamuko.gameSkin');
    assert.ok(pageLook('chess', null, 'glass').glass);
    const normal = JSON.stringify(savedGlassStyles());
    for (const wrong of ['{', '[]', '5', '{"version":99}', '{"styles":null}']) {
        localStorage.setItem('gamuko.glassSettings', wrong);
        assert.equal(JSON.stringify(savedGlassStyles()), normal, wrong);
    }
    localStorage.removeItem('gamuko.glassSettings');
});

test('ads: an online round updates the side slot without interrupting the table', () => {
    let rounds = 0;
    let breaks = 0;
    const ads = new GoogleAds({}, {
        ready: Promise.resolve(),
        asksGoogle: () => false,
        googleShown: () => undefined,
        show: () => { breaks++; return null; },
    });
    ads.onSideRound = () => rounds++;
    ads.next('santase-next_hand', true);
    assert.equal(rounds, 1);
    assert.equal(breaks, 0);
    ads.next('santase-next_hand');
    assert.equal(rounds, 2);
    assert.equal(breaks, 1);
});
