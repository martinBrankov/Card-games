import { groupFor } from './core/cardTable';
import { pageLook, type CardTheme } from './core/pageLook';
import { currentPlayer, lobbyUrl, signIn } from './playerAccess';
import './play.css';
import { playScenery } from './playScenery';
import { App } from './core/App';
import { GAMES, gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';
import { webPanels } from './playPanels';
import { byId, linkMenu, linkSound, playControls, revealGame, sceneLoader } from './playControls';
import { PictureQueue } from './core/game/PictureQueue';
import { fetchFlags, loadFeatures, loadSkin } from './featureFlags';
import { previewSkin } from '../../shared/gameSkin';
import { DEFAULT_SKIN } from '../../shared/flags';
import { beforePlay, offersOnline, sharedInvitation } from './onlinePlay';
import { gameHidden, liveLobby } from './hiddenGames';
import { isGameServer } from '../../shared/gameServers';
import { SITE_API } from '../../shared/siteApi';
import { canBeWatched } from './core/spectate';
import { gameFiles } from './gameFiles';
import { perks } from '../../shared/coins';
import { coinHelp } from './coinHelp';

const params = new URLSearchParams(location.search);
declare const __SINGLE_GAME__: string | undefined;
const standalone = typeof __SINGLE_GAME__ === 'string' ? __SINGLE_GAME__ : undefined;
const gameId = standalone || params.get('game');
const link = new URLSearchParams(location.hash.slice(1));
/** Somebody opened a link for watching: the page is a client of the game's server without a seat. */
const watch = standalone ? null : link.get('watch');
if (watch !== null && gameId && !params.has('server')) {
    const on = link.get('on') ?? '';
    params.set('server',isGameServer(on,gameId) ? on : SITE_API.replace(/^http/,'ws') + 'games/' + gameId);
    history.replaceState(history.state,'','?' + params + location.hash);
}
// Everybody plays, signed in or as a guest (`player` null). The feature flags load while the sign-in is checked; they may differ per game (no ads in the children's games).
const flags = standalone ? null : fetchFlags();
const lobby = standalone ? null : liveLobby();
const hidden = lobby && gameId ? gameHidden(gameId, params, lobby) : false;
const player = standalone ? null : await currentPlayer();
const features = flags ? await loadFeatures(player, flags, gameInfo(gameId ?? '')?.id ?? null) : null;

// A game that the backoffice hides does not open by its address either: back to the lobby.
if (await hidden) {
    location.replace(lobbyUrl());
    await new Promise<never>(() => {});
}

const pack = standalone ? null : params.get('pack');
const info = gameInfo(gameId ?? '');
if (info) await gameFiles(info.id, info.name, lobbyUrl());

playScenery((info ?? GAMES[0]).id);
// The skin: the backoffice's choice for this game (Скинове), or the one asked for in the address.
// Gamuko Coins: a player's own skin and the days without ads, as the browser heard them last.
const mine = features?.coins ? perks(player?.name) : null;
const skin = previewSkin(params) ?? mine?.skin ?? (flags ? await loadSkin(flags, info?.id ?? null) : DEFAULT_SKIN);
// The loader's picture comes with the page, then the first screen's, then the rest behind the game.
const pictures = new PictureQueue();
const palette = groupFor(gameId ?? '');
let table: CardTheme | null = null;
if (palette && info && skin === 'emerald') {
    try {
        const { prepareTable } = await import('./core/belotEmerald/sharedTable');
        // Online tables skip the lobby gate. Avoid delaying their connection for a cosmetic lookup.
        const kinds = params.has('server') ? undefined : (await lobby)?.categories;
        const category = params.has('server') ? (await flags)?.categoryOf?.[info.id]
            : kinds?.find(c => c.games?.some(g => g.id === info.id))?.id;
        table = await prepareTable(palette, info.name, info.id, pictures, category);
    } catch (error) {
        console.error('Card table could not load', error);
    }
}
// The page's UI material, decided once; every part gets it through the theme.
const look = pageLook(gameId, table, skin);
const topInset = playControls(Boolean(standalone), look, gameId !== 'super-rabbit');
const emerald = gameId === 'belot' && skin === 'emerald'
    ? Promise.all([
        import('./core/belotEmerald'),
        // its own HTML shows them: part of the first screen
        import('./core/emeraldPack').then(pack => pack.portraitsReady()).catch(error => console.warn('Portraits', error)),
    ]).then(([table]) => table).catch(error => {
        console.error('Belot table could not load', error);
        return null;
    }) : null;
// Somebody who watches has no menu of the game: the way out is the button of the page.
if (watch !== null) {
    document.body.classList.add('watching');
    byId('back').hidden = false;
}
document.title = `${info?.name ?? 'Игра'} · Card Games`;
const online = offersOnline(info?.id ?? null,player,params,features?.multiplayer);
const invitation = link.get('join');
if (!standalone && info && invitation !== null && !params.get('server')) {
    sharedInvitation(info.id,info.name,invitation,!player,online,lobbyUrl(),signIn);
    await new Promise<never>(() => {});
}
if (info && !params.get('server') && (info.id === 'tabla' || online)) {
    // The preview sits above the loader. Keep the loader until the stage and controls are ready.
    await beforePlay(info.id,info.name,info.online,online,player ? undefined : signIn);
}

// The app builds of one game (operators) show none.
// The flag „Google реклами“ (backoffice → Флагове) switches them off for everyone or for groups of players.
// Where Google has no ad, our own of the lobby's settings takes the place.
// The app for phones has the same ones (core/ads/NativeAds.ts).
const panels = features && lobby ? webPanels(features.ads && !mine?.noAds, lobby) : undefined;
const help = features && info && !params.has('server') ? coinHelp(info.id, (await flags)?.categoryOf, player, features, (on) => panels?.ads.asked(on)) : undefined;

App.play({ stageHost: byId('stage'), controls: byId('play-controls'), game: gameId, pack, topInset, watch, linkMenu: watch === null ? linkMenu : undefined, ads: panels?.ads, help, look, pictures, onBusy: sceneLoader })
    .then(async ({ app, game }) => {
        linkSound(app.injector.get(SOUND));
        if (player?.auth === 'supabase' && params.has('server') && !params.has('private') && watch === null) {
            const { bindOpponents } = await import('./core/net/tableFriends');
            bindOpponents(app.stage);
        }
        // At a table of our server whoever gets the link sees the game live: the server sends it to them too.
        const share = !standalone && watch === null && params.has('server') && canBeWatched(info)
            ? async ()=>{ void (await import('./core/net/TableShare')).TableShare.current?.open(); } : undefined;
        // The menus of the scene take it from the page's look; Belot's own table has no such look.
        if (look.navigation) look.navigation.share = share;
        if (emerald) (await emerald)?.mountEmerald(game, app.stage,share);
        revealGame();
        panels?.mount(info ?? GAMES[0]);
    })
    .catch((error: unknown) => {
        // A game with a page of its own (Forest Sprint, Wild: Pixi may fail before their software renderer starts).
        if (info?.fallbackPage && !standalone) {
            const fallback = new URL('./' + info.fallbackPage, location.href);
            for (const [key, value] of params) if (!fallback.searchParams.has(key)) fallback.searchParams.set(key, value);
            fallback.searchParams.set('skin', skin);
            location.replace(fallback);
            return;
        }
        console.error(error);
        const pre = document.createElement('pre');
        pre.className = 'play-error';
        pre.textContent = `Грешка при стартиране:\n${String((error as Error)?.stack ?? error)}`;
        byId('stage').replaceChildren(pre);
        revealGame();
    });
