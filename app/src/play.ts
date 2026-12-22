import { groupFor } from './core/cardTable';
import { pageLook, type CardTheme } from './core/pageLook';
import { requirePlayer } from './playerAccess';
import './play.css';
import { App } from './core/App';
import { gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';
import { GoogleAds } from './core/ads/GoogleAds';
import { byId, linkMenu, linkSound, playControls, revealGame } from './playControls';
import { fetchFlags, loadFeatures } from './featureFlags';
import { chooseMode, offersOnline } from './onlinePlay';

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
const palette = groupFor(gameId ?? '');
let table: CardTheme | null = null;
if (palette && info && params.get('table') !== 'original') {
    try {
        const { prepareTable } = await import('./core/belotEmerald/sharedTable');
        table = await prepareTable(palette, info.name, info.id);
    } catch (error) {
        console.error('Card table could not load', error);
    }
}
// The page's UI material, decided once; every part gets it through the theme.
const look = pageLook(gameId, table);
const topInset = playControls(Boolean(standalone), look);
const emerald = gameId === 'belot' && params.get('table') !== 'original'
    ? import('./core/belotEmerald').catch(error => {
        console.error('Belot table could not load', error);
        return null;
    }) : null;
document.title = `${info?.name ?? 'Игра'} · Card Games`;
// On gamuko.com a game with an online version asks first: against a player through our server, or the computer.
if (!standalone && info && offersOnline(info.id, player, params)) {
    revealGame();
    await chooseMode(info.id, info.name);
}

// AdSense is for websites: the app builds of one game (mobile, operators) show no web ads.
// The flag „Google реклами“ (backoffice → Флагове) switches them off for everyone or for groups of players.
const ads = features ? GoogleAds.forPage({ allowed: features.ads }) : undefined;

App.play({ stageHost: byId('stage'), controls: byId('play-controls'), game: gameId, pack, topInset, linkMenu, ads, look })
    .then(async ({ app, game }) => {
        linkSound(app.injector.get(SOUND));
        if (emerald) (await emerald)?.mountEmerald(game, app.stage);
        revealGame();
    })
    .catch((error: unknown) => {
        if (gameId === 'forest-sprint' && !standalone) {
            location.replace('./sprint.html' + location.search);
            return;
        }
        // Pixi may fail before WildView can choose its software renderer.
        if (gameId === 'wild' && !standalone) {
            const fallback = new URL('./wolf.html', location.href);
            fallback.search = location.search;
            fallback.searchParams.set('lite', '1');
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
