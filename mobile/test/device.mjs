/**
 * The built app on an Android device or emulator (one connected with adb), without internet: it installs, opens the
 * lobby, starts games that are inside it, „Back“ goes from a game to the lobby and from the lobby out of the app. A game
 * for many players says that it needs internet; with the internet on it takes a place at a table of our real server as a
 * guest, and leaves it at once. A game that is not inside is downloaded, starts again without internet, and gives its
 * place to the next one when the phone is full.
 *
 *   node mobile/test/device.mjs <app.apk>      pictures: mobile/.build/shots/device-*.png – look at them
 *
 * The page is asked through the WebView's DevTools (a debug build opens them); taps and keys go through adb.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '..');
const { id } = JSON.parse(readFileSync(join(MOBILE, 'app.json'), 'utf8'));
/** Inside the app: cards, a board and 3D. */
const games = ['belot', 'chess', 'forest-sprint'];
/** Downloaded with the first start. */
const BIG = 'dragon-rider';
/** The games against people (`online` in game.json). */
const online = new Set(readdirSync(join(MOBILE, '../app/src/game')).flatMap((folder) => {
    const file = join(MOBILE, '../app/src/game', folder, 'game.json');
    const game = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    return game.online ? [game.id] : [];
}));
const SHOTS = join(MOBILE, '.build/shots');
const PORT = 9333;
const problems = [];

/** One adb command; a device that went offline for a moment (a busy emulator) is waited for, twice. */
function adb(...args) {
    for (let left = 2; ; left--) {
        try {
            return execFileSync('adb', args, { maxBuffer: 64e6, timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] });
        } catch (error) {
            const text = String(error.stderr ?? '').trim();
            if (!left || !/offline|closed|not found|no devices/.test(text)) throw new Error(`adb ${args.join(' ')}: ${text || error.message}`);
            console.log(`adb ${args[0]} ${args[1] ?? ''}: ${text} – once more`);
            execFileSync('adb', ['wait-for-device'], { timeout: 90000 });
        }
    }
}
const shell = (...args) => adb('shell', ...args).toString().trim();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** The page as the WebView draws it (`page-…`) and then the screen of the device, which must show the same. */
async function shot(name) {
    try {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(SHOTS, `page-${name}.png`), Buffer.from(data, 'base64'));
    } catch (error) {
        console.log(`page-${name}: ${error.message}`);
    }
    writeFileSync(join(SHOTS, `device-${name}.png`), adb('exec-out', 'screencap', '-p'));
}

/** Waits until `ask` gives something truthy; an error of `ask` (the page is changing) counts as not yet. */
async function until(what, ask, ms = 60000) {
    const end = Date.now() + ms;
    let last = '';
    while (Date.now() < end) {
        try {
            const value = await ask();
            if (value) return value;
        } catch (error) {
            last = ` (${error.message})`;
        }
        await sleep(500);
    }
    throw new Error(`waited ${ms / 1000} s for ${what}${last}`);
}

let socket = null;
let calls = 0;
const waiting = new Map();

async function connect() {
    const pid = await until('the app', () => shell('pidof', id));
    await until('the WebView', async () => {
        adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`);
        const pages = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
        const page = pages.find((p) => p.type === 'page' && p.url.startsWith('https://gamuko.com/')); // Google's SDK has hidden pages of its own
        if (!page) return false;
        socket = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: () => reject(new Error('DevTools refused')) }));
        socket.onmessage = listen;
        // The first page only leads to the lobby: caught in between, it never answers, and the next one is asked.
        await send('Runtime.enable');
        await send('Log.enable');
        return true;
    });
}

function listen({ data }) {
    const message = JSON.parse(data);
    if (message.id) {
        waiting.get(message.id)?.(message);
        waiting.delete(message.id);
    } else if (message.method === 'Runtime.exceptionThrown') {
        const { exceptionDetails: e } = message.params;
        problems.push(`exception: ${e.exception?.description ?? e.text}`);
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error' && !/ERR_(INTERNET_DISCONNECTED|NAME_NOT_RESOLVED|NETWORK_CHANGED|ADDRESS_UNREACHABLE|CONNECTION_\w+|NETWORK_ACCESS_DENIED)/.test(message.params.entry.text)) {
        problems.push(`${message.params.entry.text} ${message.params.entry.url ?? ''}`);
    }
}

function send(method, params = {}) {
    return new Promise((resolve, reject) => {
        const call = ++calls;
        const timer = setTimeout(() => reject(new Error(`${method}: no answer`)), 10000);
        waiting.set(call, (message) => {
            clearTimeout(timer);
            if (message.error) reject(new Error(message.error.message));
            else resolve(message.result);
        });
        socket.send(JSON.stringify({ id: call, method, params }));
    });
}

const ask = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
const inLobby = () => ask("location.pathname === '/lobby/' && document.documentElement.classList.contains('ready')");

/** The button of the window over the game whose text begins so. */
const button = (text) => `[...document.querySelectorAll('dialog button')].find(b => b.textContent.startsWith('${text}'))`;
/** `ad`: a full-screen ad may come before it; else the last one was just now. */
async function open(game, ad = false) {
    await ask(`sessionStorage.setItem('gamuko.adAt', String(${ad ? 0 : 'Date.now()'}))`);
    if (!(await ask(`!!document.querySelector('.tile[data-game="${game}"]')`))) throw new Error(`${game} is not in the lobby (hidden in the backoffice?)`);
    await ask(`document.querySelector('.tile[data-game="${game}"]').click()`);
}

function internet(on) {
    for (const kind of ['wifi', 'data']) shell('svc', kind, on ? 'enable' : 'disable');
}

/** At a table of our server and out again. */
async function playOnline(game) {
    await open(game);
    await until('the choice without internet', () => ask(`${button('Намери играч')}?.disabled`));
    internet(true);
    await until('„Намери играч“ switched on by the internet', () => ask(`${button('Намери играч')}?.disabled === false`));
    await ask(`${button('Намери играч')}.click()`);
    await until('the page of the table, still in the app', () => ask("location.origin === 'https://gamuko.com' && location.search.includes('server=')"));
    await until('the server\'s list of waiting players', () => ask("/Търсим (съперник|играчи)|Намерени играчи/.test(document.body.innerText)"));
    await shot(`${game}-table`);
    await back('the table');
}

const started = (game) => until(game, () => ask(`location.pathname === '/play.html' && location.search.includes('game=${game}') && document.readyState === 'complete' && !document.body.classList.contains('game-loading')`), 120000);

async function back(from) {
    shell('input', 'keyevent', 'KEYCODE_BACK');
    await until(`„Back“ from ${from} to the lobby`, inLobby);
}

/** Bytes that each game still has to download, as the native part counts them. */
async function toDownload() {
    const { result } = await send('Runtime.evaluate', { expression: "fetch('/app/state').then(r => r.json()).then(s => JSON.stringify(s.games))", awaitPromise: true, returnByValue: true });
    return JSON.parse(result.value);
}

async function downloads() {
    internet(false);
    await until('no internet', () => ask('!navigator.onLine'));
    await open(BIG);
    await until('„needs internet“ for the first start', () => ask("document.querySelector('dialog')?.innerText.includes('За първото пускане')"));
    await shot('download-offline');
    internet(true);
    await until('the size, asked first', () => ask(`!!${button('Свали')}`));
    await shot('download-ask');
    const start = Date.now();
    await ask(`${button('Свали')}.click()`);
    await started(BIG);
    console.log(`${BIG}: downloaded and started in ${((Date.now() - start) / 1000).toFixed(1)} s`);
    await back(BIG);
    internet(false);
    await until('no internet', () => ask('!navigator.onLine'));
    await open(BIG);
    await started(BIG);
    await sleep(4000);
    await shot(`${BIG}-again-offline`);
    await back(BIG);
    const needs = await toDownload();
    if (needs[BIG]) problems.push(`${BIG} is not whole on the phone`);
    // Another game that is in the lobby now, small enough not to ask first and only for one player (no other window).
    const shown = JSON.parse(await ask("JSON.stringify([...document.querySelectorAll('.tile')].map(t => t.dataset.game))"));
    const NEXT = shown.find((game) => needs[game] > 3e5 && needs[game] < 9e6 && !online.has(game));
    if (!NEXT) throw new Error('no other game to download');

    // Full but for 120 MB: less than the app leaves to the phone, so the game played before has to go.
    const free = () => Number(shell('df', '-k', '/data').split('\n').at(-1).trim().split(/\s+/)[3]);
    shell('fallocate', '-l', String((free() - 120 * 1024) * 1024), '/data/local/tmp/full');
    try {
        console.log(`free: ${Math.round(free() / 1024)} MB`);
        internet(true);
        await until('internet', () => ask('navigator.onLine'));
        await open(NEXT);
        await started(NEXT);
        await back(NEXT);
        const left = await toDownload();
        console.log(`the phone is full: ${NEXT} still needs ${left[NEXT]} bytes, ${BIG} ${left[BIG]}`);
        if (left[NEXT] || !left[BIG]) problems.push('the game not played last did not make room');
    } finally {
        shell('rm', '/data/local/tmp/full');
    }
}

/** The site's ads in the app, as Google's test ads: the places of the lobby, and the full-screen one before a game. */
async function ads() {
    internet(true);
    await until('internet', () => ask('navigator.onLine'));
    await ask("sessionStorage.removeItem('gamuko.adPrepared'); location.reload()");
    await until('the lobby', inLobby);
    if (!(await ask("/ GamukoTest/.test(navigator.userAgent)"))) throw new Error('not an emulator: these would be real ads');
    if (!(await ask("typeof window.gmaSdk === 'object'"))) problems.push("Google's SDK does not know the WebView (registerWebView)");
    await until('places for ads', () => ask("document.querySelectorAll('.ad').length > 1"));
    await ask("document.querySelector('.ad').scrollIntoView({ block: 'center' })");
    await until('an ad in the first place', () => ask("!!document.querySelector('.ad')?.childElementCount"));
    await sleep(10000);
    console.log('the units of AdSense: ' + await ask("JSON.stringify([...document.querySelectorAll('ins.adsbygoogle')].map(e => [e.dataset.adSlot, e.dataset.adtest, e.dataset.adStatus, e.dataset.anchorStatus]))"));
    console.log('Google answered: ' + await ask("JSON.stringify(performance.getEntriesByType('resource').filter(e => /googleads|pagead/.test(e.name)).map(e => [e.name.split('?')[0], e.responseStatus]))"));
    await shot('ads-lobby');
    await until('a full-screen ad ready for the game', () => ask("Number(sessionStorage.getItem('gamuko.adPrepared')) > 0"));
    const onScreen = () => /(topResumedActivity|mResumedActivity).*AdActivity/.test(shell('dumpsys', 'activity', 'activities'));
    // now and then the place is a sponsor's (`googlePercent`)
    for (let left = 6; ; left--) {
        if (!left) throw new Error('only sponsors before the game');
        await open('sudoku', true);
        const google = await until('the ad before the game', async () => (onScreen() ? 'yes' : (await ask("!!document.querySelector('.house-break[open]')")) && 'no'));
        if (google === 'yes') break;
        await shot('ads-sponsor');
        await ask("document.querySelector('.house-break-close').click()");
        await started('sudoku');
        await back('sudoku');
    }
    await sleep(3000);
    writeFileSync(join(SHOTS, 'device-ads-full.png'), adb('exec-out', 'screencap', '-p'));
    // Google's test ad does not listen to „Back“: its × is in the top right corner (22 CSS pixels in, 24 down).
    await until('the × of the ad', async () => {
        const [width] = shell('wm', 'size').match(/\d+(?=x\d+\s*$)/) ?? [];
        shell('input', 'tap', String(Number(width) - 44), '48');
        await sleep(2000);
        return !onScreen();
    });
    await started('sudoku');
    await back('sudoku');
    console.log('ads: the places of the lobby and the full-screen one before a game');
}

async function main() {
    mkdirSync(SHOTS, { recursive: true });
    // A smaller screen (360 × 740 CSS pixels): the emulator draws without a graphics card.
    if (process.env.EMULATOR) {
        shell('wm', 'size', '720x1480');
        shell('wm', 'density', '320');
    }
    shell('settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed');
    internet(false);
    adb('install', '-r', process.argv[2]);
    shell('am', 'start', '-n', `${id}/.MainActivity`);
    await connect();
    await until('the lobby', inLobby);
    console.log('the lobby is ready');
    await sleep(4000);
    await shot('lobby');
    const shown = await ask("[...new Set([...document.querySelectorAll('.tile')].map(t => t.dataset.game))].sort().join()");
    if (shown.split(',').length < 100) problems.push(`the lobby shows only ${shown}`);
    if (!(await ask(`!!document.querySelector('.tile[data-game="${BIG}"] .tile-download') && !document.querySelector('.tile[data-game="belot"] .tile-download')`))) problems.push('the marks of the games to download');
    for (const game of games) {
        const start = Date.now();
        await open(game);
        if (online.has(game)) {
            await until(`${game}: „needs internet“`, () => ask(`document.querySelector('dialog')?.innerText.includes('нужен достъп до интернет') && ${button('Намери играч')}.disabled`));
            await shot(`${game}-offline`);
            await ask(`${button('Игра с бот')}.click()`);
        }
        await started(game);
        console.log(`${game}: started in ${((Date.now() - start) / 1000).toFixed(1)} s`);
        await sleep(4000);
        await shot(game);
        const error = await ask("document.querySelector('.play-error')?.textContent ?? ''");
        if (error) problems.push(`${game}: ${error}`);
        await back(game);
    }
    const table = games.find((game) => online.has(game));
    if (table) {
        await playOnline(table);
        console.log(`${table}: at a table of the server`);
    }
    await downloads();
    await ads();
    shell('input', 'keyevent', 'KEYCODE_BACK');
    await until('„Back“ out of the lobby', () => !/topResumedActivity.*com\.gamuko/.test(shell('dumpsys', 'activity', 'activities')), 15000);
}

try {
    await main();
} catch (error) {
    problems.push(error.message);
    try {
        console.log(shell('logcat', '-d', '-t', '300', '*:W'));
        await shot('failed');
    } catch { /* the device is gone */ }
}
for (const problem of problems) console.log(`✗ ${problem}`);
if (!problems.length) console.log(`✓ the app on Android, the lobby, ${games.join(', ')} without internet, a table of the server, downloads, room for the next game, „Back“`);
process.exit(problems.length ? 1 : 0);
