import { groupFor } from './core/cardTable';
import { pageLook, type CardTheme } from './core/pageLook';
import { requirePlayer } from './playerAccess';
import './play.css';
import { App } from './core/App';
import { gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';
import { GoogleAds } from './core/ads/GoogleAds';
import { byId, linkMenu, linkSound, playControls, revealGame, sceneLoader } from './playControls';
import { PictureQueue } from './core/game/PictureQueue';
import { fetchFlags, loadFeatures, loadSkin } from './featureFlags';
import { previewSkin } from '../../shared/gameSkin';
import { DEFAULT_SKIN } from '../../shared/flags';
import { beforePlay, offersOnline } from './onlinePlay';

const params = new URLSearchParams(location.search);
declare const __SINGLE_GAME__: string | undefined;
const standalone = typeof __SINGLE_GAME__ === 'string' ? __SINGLE_GAME__ : undefined;
const gameId = standalone || params.get('game');
// The feature flags load while the sign-in is checked; they may differ per game (no ads in the children's games).
const flags = standalone ? null : fetchFlags();
const player = standalone ? null : await requirePlayer();
const features = flags ? await loadFeatures(player, flags, gameInfo(gameId ?? '')?.id ?? null) : null;

const pack = standalone ? null : params.get('pack');
const info = gameInfo(gameId ?? '');
// The skin: the backoffice's choice for this game (Скинове), or the one asked for in the address.
const skin = previewSkin(params) ?? (flags ? await loadSkin(flags, info?.id ?? null) : DEFAULT_SKIN);
// The loader's picture comes with the page, then the first screen's, then the rest behind the game.
const pictures = new PictureQueue();
const palette = groupFor(gameId ?? '');
let table: CardTheme | null = null;
if (palette && info && skin === 'emerald') {
    try {
        const { prepareTable } = await import('./core/belotEmerald/sharedTable');
        table = await prepareTable(palette, info.name, info.id, pictures);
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
if (info && !params.get('server') && (info.id === 'tabla' || online)) {
    // The preview sits above the loader. Keep the loader until the stage and controls are ready.
    await beforePlay(info.id,info.name,info.online,online);
}

// At a table of our server the page first looks for players: that is shown over the empty scene.
if (!standalone && info?.online && params.get('server')) revealGame();

// AdSense is for websites: the app builds of one game (mobile, operators) show no web ads.
// The flag „Google реклами“ (backoffice → Флагове) switches them off for everyone or for groups of players.
const ads = features ? GoogleAds.forPage({ allowed: features.ads }) : undefined;

App.play({ stageHost: byId('stage'), controls: byId('play-controls'), game: gameId, pack, topInset, linkMenu, ads, look, pictures, onBusy: sceneLoader })
    .then(async ({ app, game }) => {
        linkSound(app.injector.get(SOUND));
        if (player?.auth === 'supabase' && params.has('server') && !params.has('private')) {
            const { bindOpponents } = await import('./core/net/tableFriends');
            bindOpponents(app.stage);
        }
        if (emerald) (await emerald)?.mountEmerald(game, app.stage);
        revealGame();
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
