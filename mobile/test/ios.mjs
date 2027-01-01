/**
 * The built app in the iPhone simulator (macOS with Xcode): the lobby and games that are inside start with every address
 * of the internet blocked; with it a guest takes a place at a table of our real server, a game that is not inside is
 * downloaded and starts again without internet, and the site's ads show in their places as Google's test ads.
 *
 *   node mobile/test/ios.mjs <App.app>      pictures: mobile/.build/shots/ios-*.png – look at them
 *
 * The app answers through files (ios/TestDriver.swift): Apple gives no way to ask the page of a simulator from outside.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '..');
const { id } = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8'));
const ADMOB = JSON.parse(readFileSync(join(MOBILE, '../shared/admob.json'), 'utf8'));
const SHOTS = join(MOBILE, '.build/shots');
const FOLDER = mkdtempSync(join(tmpdir(), 'gamuko-'));
/** Downloaded with the first start. */
const BIG = 'dragon-rider';
const problems = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 300000, maxBuffer: 64e6, env: { ...process.env, SIMCTL_CHILD_GAMUKO_TEST: FOLDER } }).toString();

let calls = 0;
async function tell(question) {
    const call = ++calls;
    const file = join(FOLDER, `${call}.json`);
    writeFileSync(join(FOLDER, 'ask.tmp'), JSON.stringify({ id: call, ...question }));
    renameSync(join(FOLDER, 'ask.tmp'), join(FOLDER, 'ask.json'));
    for (const end = Date.now() + 10000; Date.now() < end; await sleep(50)) {
        if (!existsSync(file)) continue;
        const { value, error } = JSON.parse(readFileSync(file, 'utf8'));
        rmSync(file);
        if (error) throw new Error(error);
        return JSON.parse(value);
    }
    throw new Error('no answer of the app');
}
const ask = (js) => tell({ js });
/** Google's full-screen ad over the page (its class), or null. */
const cover = (close = false) => tell({ close });

async function until(what, check, ms = 60000) {
    let last = '';
    for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) {
        try {
            const value = await check();
            if (value) return value;
        } catch (error) {
            last = ` (${error.message})`;
        }
    }
    throw new Error(`waited ${ms / 1000} s for ${what}${last}`);
}

const shot = (name) => simctl('io', 'booted', 'screenshot', join(SHOTS, `ios-${name}.png`));
const inLobby = () => ask("location.pathname === '/lobby/' && document.documentElement.classList.contains('ready')");
const started = (game) => until(game, () => ask(`location.pathname === '/play.html' && location.search.includes('game=${game}') && document.readyState === 'complete' && !document.body.classList.contains('game-loading')`), 120000);
const button = (text) => `[...document.querySelectorAll('dialog button')].find(b => b.textContent.startsWith('${text}'))`;
/** `void`: the page goes away before it could answer. */
const later = (js) => ask(`void setTimeout(() => { ${js} })`);

/** `ad`: a full-screen ad may come before it; else the last one was just now. */
async function open(game, ad = false) {
    await ask(`sessionStorage.setItem('gamuko.adAt', String(${ad ? 0 : 'Date.now()'}))`);
    if (!(await ask(`!!document.querySelector('.tile[data-game="${game}"]')`))) throw new Error(`${game} is not in the lobby (hidden in the backoffice?)`);
    await later(`document.querySelector('.tile[data-game="${game}"]').click()`);
}
async function lobby() {
    await later("location.assign('/lobby/')");
    await until('the lobby', inLobby);
}

async function withoutInternet() {
    await tell({ internet: false });
    await later('location.reload()');
    await sleep(1000);
    await until('the lobby', inLobby);
    await sleep(3000);
    await shot('lobby');
    const shown = await ask("new Set([...document.querySelectorAll('.tile')].map(t => t.dataset.game)).size");
    if (shown < 100) problems.push(`the lobby shows only ${shown} games`);
    for (const game of ['sudoku', 'forest-sprint', 'belot']) {
        const start = Date.now();
        await open(game);
        if (game === 'belot') {
            await until('the choice', () => ask(`!!${button('Игра с бот')}`));
            await ask(`${button('Игра с бот')}.click()`);
        }
        await started(game);
        console.log(`${game}: started in ${((Date.now() - start) / 1000).toFixed(1)} s`);
        await sleep(4000);
        await shot(game);
        await lobby();
    }
}

/** The server sends the player back to https://gamuko.com; the app opens its own page and keeps the session. */
async function atTable() {
    await tell({ internet: true });
    await open('belot');
    await until('„Намери играч“', () => ask(`${button('Намери играч')}?.disabled === false`));
    await later(`${button('Намери играч')}.click()`);
    await until('the page of the table, in the app', () => ask("location.protocol === 'capacitor:' && location.search.includes('server=')"));
    await until("the server's list of waiting players", () => ask("/Търсим (съперник|играчи)|Намерени играчи/.test(document.body.innerText)"));
    console.log('belot: at a table of the server');
    await shot('table');
    await lobby();
}

async function downloads() {
    await open(BIG);
    await until('the size, asked first', () => ask(`!!${button('Свали')}`));
    await shot('download');
    const start = Date.now();
    await ask(`${button('Свали')}.click()`);
    await started(BIG);
    console.log(`${BIG}: downloaded and started in ${((Date.now() - start) / 1000).toFixed(1)} s`);
    await lobby();
    const { games } = await ask("fetch('/app/state').then(r => r.json())");
    if (games[BIG]) problems.push(`${BIG} is not whole on the phone`);
    await tell({ internet: false });
    await open(BIG);
    await started(BIG);
    await sleep(4000);
    await shot(`${BIG}-offline`);
    await lobby();
    await tell({ internet: true });
}

async function ads() {
    await ask("sessionStorage.removeItem('gamuko.adPrepared')");
    await lobby();
    if (!(await ask('/ GamukoTest/.test(navigator.userAgent)'))) throw new Error('not the simulator: these would be real ads');
    if (!(await ask('!!window.webkit?.messageHandlers?.getGmaQueryInfo'))) problems.push("Google's SDK does not know the web view (registerForAds)");
    await until('places for ads', () => ask("document.querySelectorAll('.ad').length > 1"));
    await ask("document.querySelector('.ad').scrollIntoView({ block: 'center' })");
    await until('an ad in the first place', () => ask("!!document.querySelector('.ad')?.childElementCount"));
    await sleep(10000);
    console.log('the units of AdSense: ' + JSON.stringify(await ask("[...document.querySelectorAll('ins.adsbygoogle')].map(e => [e.dataset.adSlot, e.dataset.adtest, e.dataset.adStatus, e.dataset.anchorStatus])")));
    console.log('Google answered: ' + JSON.stringify(await ask("performance.getEntriesByType('resource').filter(e => /googleads|pagead/.test(e.name)).map(e => [e.name.split('?')[0], e.responseStatus])")));
    await shot('ads-lobby');
    // the lobby asks for it once; Google sometimes has none, also of its test ads
    for (let left = 4; ; left--) {
        try {
            await until('a full-screen ad ready for the game', () => ask("Number(sessionStorage.getItem('gamuko.adPrepared')) > 0"), 30000);
            break;
        } catch (error) {
            console.log('AdMob: ' + (await ask(`Promise.race([Capacitor.Plugins.AdMob.prepareInterstitial({ adId: '${ADMOB.ios.interstitial}', isTesting: true }).then(v => 'loaded ' + JSON.stringify(v), e => 'error ' + (e?.message ?? e)), new Promise(r => setTimeout(r, 8000, 'no answer in 8 s'))])`)));
            if (!left) throw error;
            await lobby();
        }
    }
    for (let left = 6; ; left--) {
        if (!left) throw new Error('only sponsors before the game');
        await open('sudoku', true);
        const kind = await until('the ad before the game', async () => (await cover()) ?? ((await ask("!!document.querySelector('.house-break[open]')")) && 'sponsor'));
        await sleep(3000);
        await shot(kind === 'sponsor' ? 'ads-sponsor' : 'ads-full');
        if (kind !== 'sponsor') {
            console.log(`full-screen ad: ${kind}`);
            await until('the × of the ad', async () => (await cover(true)) === null || (await sleep(1500), (await cover()) === null));
            await started('sudoku');
            break;
        }
        await ask("document.querySelector('.house-break-close').click()");
        await started('sudoku');
        await lobby();
    }
    await lobby();
}

mkdirSync(SHOTS, { recursive: true });
try {
    simctl('install', 'booted', process.argv[2]);
    simctl('launch', 'booted', id);
    await until('the lobby', inLobby, 120000);
    console.log('the lobby is ready');
    await sleep(3000);
    for (const part of [withoutInternet, atTable, downloads, ads]) {
        try {
            await part();
        } catch (error) {
            problems.push(`${part.name}: ${error.message}`);
            try { await shot(`failed-${part.name}`); } catch { /* the simulator is gone */ }
            try { console.log(await ask('location.href + " " + document.body.innerText.slice(0, 300)')); } catch { /* the page too */ }
            try {
                await cover(true);
                await tell({ internet: true });
                await lobby();
            } catch { /* the next part says so */ }
        }
    }
} catch (error) {
    problems.push(error.message);
    try { await shot('failed'); } catch { /* the simulator is gone */ }
}
for (const problem of problems) console.log(`✗ ${problem}`);
if (!problems.length) console.log('✓ the app on iPhone: the lobby and games without internet, a table of the server, downloads, ads');
process.exit(problems.length ? 1 : 0);
