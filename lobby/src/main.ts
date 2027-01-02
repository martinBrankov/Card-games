/**
 * The lobby: every game of the app, by kind, as banners that open the game.
 *
 * The games come from the app's catalog (`@app/core/game/catalog`, made from each game's game.json),
 * the kinds, banner shapes, the header's scenes and the spotlight from the live settings the backoffice saves
 * (`shared/siteApi.ts`: our server, on the published site) or else the built copy of `data/lobby.json`, the pictures from
 * `lobby/banners/` (`__BANNERS__`, written by build.mjs; `lobby-logo.webp` is the lobby's own title, `header-<scene>-…`
 * the header's scenes). See app/docs/lobby.md.
 */
import { GAMES } from '@app/core/game/catalog';
import { liveSetting } from '../../shared/siteApi';
import { NATIVE_APP } from '../../shared/appFiles';
import { houseAds } from '../../shared/houseAds';
import { isOn, parseFlags } from '../../shared/flags';
import bundledFlags from '../../shared/flags.json';
import { activeSession, type AuthMode } from '../../shared/playerSession';
import adsJson from '../data/ads.json';
import configJson from '../data/lobby.json';
import { Backdrop } from './fx/Backdrop';
import { Look } from './fx/look';
import { watchScrolling } from './fx/scrolling';
import { adsMode } from './model/ads';
import { pictureUrl } from './model/banners';
import { headerScenes } from './model/header';
import { buildLobby, LOBBY_ART_ID, withNewGames, type LobbyConfig } from './model/lobby';
import { perks } from '../../shared/coins';
import { mountAccount } from './view/Account';
import { mountAds } from './view/Ads';
import { mountAdSettings } from './view/adSettings';
import { mountDownloads } from './view/Downloads';
import { nativeAdSettings, prepareBreak, TEST_ADS } from '../../shared/nativeAds';
import { LobbyPage } from './view/LobbyPage';
import { mountOpenTables } from './view/OpenTables';

// Preview is scoped to the editor tab. Public visits use the live settings, else the built configuration.
const preview = new URLSearchParams(location.search).get('preview');
const draft = preview && window.parent !== window ? sessionStorage.getItem('lobby.preview.' + preview) : null;
// the flags and the player decide the ads; asked for together with the lobby, so the page does not wait longer
const [live, liveFlags, player] = draft ? [null, null, null] : await Promise.all([
    liveSetting('lobby') as Promise<LobbyConfig | null>,
    liveSetting('flags'),
    Promise.race([
        activeSession(document.documentElement.dataset.auth as AuthMode, new URL('./', location.href)).catch(() => null),
        new Promise<null>((resolve) => setTimeout(resolve, 1500, null)),
    ]),
]);
const config: LobbyConfig = draft ? JSON.parse(draft) : Array.isArray(live?.categories) ? withNewGames(live, configJson) : configJson;
const version = new URLSearchParams(location.search).get('v');
const categories = buildLobby(GAMES, config, __BANNERS__);
const root = document.getElementById('lobby');
if (!root) throw new Error('#lobby missing in index.html');

watchScrolling(window);
const look = new Look();
look.start();
new Backdrop(look).mount(document.body);
// the lobby's own pictures: the title's logo (at most 170 px high, styles.css .title-logo), the header's glint and ornament
const art = __BANNERS__[LOBBY_ART_ID];
const titleLogo = pictureUrl(art, 'logo', 260, 170, window.devicePixelRatio, 'contain');
const page = new LobbyPage(root, categories, config, version, {
    logo: titleLogo,
    scenes: headerScenes(config.header, __BANNERS__).filter((scene) =>
        !config.categories.some((c) => c.id === scene.kind && !categories.some((visible) => visible.id === c.id))),
    interval: config.header?.intervalMs,
    spark: art?.spark ?? null,
    divider: art?.divider ?? null,
    look,
});
page.scenes.mount(document.body);
const flags = parseFlags(liveFlags ?? bundledFlags);
if (!draft) {
    mountAccount(page.header.element, { on: (name) => isOn(flags, 'coins', name), icon: pictureUrl(art, 'coin', 24, 24, window.devicePixelRatio) });
    mountOpenTables((id) => GAMES.find((game) => game.id === id)?.name ?? 'Игра');
}
const client = document.querySelector<HTMLMetaElement>('meta[name="google-adsense-account"]')?.content ?? '';
// Without internet the app has none: nothing would come and a tap would lead nowhere.
const ads = NATIVE_APP && !navigator.onLine ? 'off' : draft ? 'house' : adsMode(location.search, { allowed: isOn(flags, 'ads', player?.name) && !(isOn(flags, 'coins', player?.name) && perks(player?.name).noAds), client, automated: navigator.webdriver });
if (NATIVE_APP) {
    mountDownloads(root);
    nativeAdSettings(root);
    // the full-screen ad of the game about to be opened
    if (ads === 'live') void prepareBreak();
}
mountAdSettings(root);
if (ads !== 'off') mountAds(page, {
    client: ads === 'house' ? '' : client,
    house: houseAds(config.houseAds),
    test: ads === 'test',
    testAds: TEST_ADS,
    config: adsJson,
    // the flag's value for a kind of games, as its games have it (`kids`: none)
    allowed: (kind) => isOn({ ...flags, categoryOf: { probe: kind } }, 'ads', player?.name, 'probe'),
});
if (!categories.length) {
    const message = document.createElement('p');
    message.style.textAlign = 'center';
    message.textContent = 'В момента няма налични игри.';
    root.querySelector('.page-inner')?.prepend(message);
}
document.documentElement.classList.add('ready');

/** For checks and screenshots: `lobby.packed()` = the tiles of every kind. */
Object.assign(globalThis, {
    lobby: {
        version: __LOBBY_VERSION__,
        categories,
        page,
        packed: () => Object.fromEntries(page.sections.map((s) => [s.category.id, s.grid.packed])),
    },
});
