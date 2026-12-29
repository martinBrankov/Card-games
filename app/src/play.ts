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

const params = new URLSearchParams(location.search);
declare const __SINGLE_GAME__: string | undefined;
const standalone = typeof __SINGLE_GAME__ === 'string' ? __SINGLE_GAME__ : undefined;
const gameId = standalone || params.get('game');
const link = new URLSearchParams(location.hash.slice(1));
if (!standalone && link.has('watch')) {
    (await import('./core/spectate')).watch(link.get('watch')!);
    await new Promise<never>(()=>{});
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

playScenery((info ?? GAMES[0]).id);
// The skin: the backoffice's choice for this game (Скинове), or the one asked for in the address.
const skin = previewSkin(params) ?? (flags ? await loadSkin(flags, info?.id ?? null) : DEFAULT_SKIN);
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

// At a table of our server the page first looks for players: that is shown over the empty scene.
if (!standalone && info?.online && params.get('server')) revealGame();

// AdSense is for websites: the app builds of one game (mobile, operators) show no web ads.
// The flag „Google реклами“ (backoffice → Флагове) switches them off for everyone or for groups of players.
// Where Google has no ad, our own of the lobby's settings takes the place.
const panels = features && lobby ? webPanels(features.ads, lobby) : undefined;
const ads = panels?.ads;

App.play({ stageHost: byId('stage'), controls: byId('play-controls'), game: gameId, pack, topInset, linkMenu, ads, look, pictures, onBusy: sceneLoader })
    .then(async ({ app, game }) => {
        linkSound(app.injector.get(SOUND));
        if (player?.auth === 'supabase' && params.has('server') && !params.has('private')) {
            const { bindOpponents } = await import('./core/net/tableFriends');
            bindOpponents(app.stage);
        }
        let drawTable: ((ctx: CanvasRenderingContext2D)=>void) | undefined;
        let share: (()=>void) | undefined;
        if (!standalone && info) {
            let open: (()=>void) | undefined;
            share = async ()=>{
                open ??= (await import('./core/spectate')).broadcaster(app.stage,game,info.id,drawTable);
                open();
            };
        }
        // The menus of the scene take it from the page's look; Belot's own table has no such look.
        if (look.navigation) look.navigation.share = share;
        if (emerald) drawTable = (await emerald)?.mountEmerald(game, app.stage,share);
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
