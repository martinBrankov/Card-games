import { groupFor } from './core/cardTable';
import { pageLook, type CardTheme } from './core/pageLook';
import { currentPlayer, lobbyUrl, signIn } from './playerAccess';
import './play.css';
import './desktop.css';
import { App } from './core/App';
import type { Stage } from './core/Stage';
import { gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';
import { GoogleAds } from './core/ads/GoogleAds';
import { byId, linkMenu, linkSound, playControls, revealGame } from './playControls';
import { fetchFlags, loadFeatures, loadSkin } from './featureFlags';
import { previewSkin } from '../../shared/gameSkin';
import { DEFAULT_SKIN } from '../../shared/flags';
import { beforePlay, offersOnline } from './onlinePlay';
import { gameHidden } from './hiddenGames';

const params = new URLSearchParams(location.search);
declare const __SINGLE_GAME__: string | undefined;
const standalone = typeof __SINGLE_GAME__ === 'string' ? __SINGLE_GAME__ : undefined;
const gameId = standalone || params.get('game');
// Everybody plays, signed in or as a guest (`player` null). The feature flags load while the sign-in is checked; they may differ per game (no ads in the children's games).
const flags = standalone ? null : fetchFlags();
const hidden = !standalone && gameId ? gameHidden(gameId, params) : false;
const player = standalone ? null : await currentPlayer();
const features = flags ? await loadFeatures(player, flags, gameInfo(gameId ?? '')?.id ?? null) : null;

// A game that the backoffice hides does not open by its address either: back to the lobby.
if (await hidden) {
    location.replace(lobbyUrl());
    await new Promise<never>(() => {});
}

const pack = standalone ? null : params.get('pack');
const info = gameInfo(gameId ?? '');

// Keep the same portrait stage and controls. The side columns only use the space left over.
if (info && !standalone) {
    const scene = document.createElement('div');
    scene.className = 'play-scenery';
    scene.setAttribute('aria-hidden', 'true');
    const shape = info.id === 'arrow-cube' ? 'wide' : 'panorama';
    scene.style.setProperty('--art', `url("./lobby/banners/${info.id}-${shape}.webp")`);
    if (features?.ads && params.get('ads') !== 'off') {
        // Layout preview only. No display ad requests or changes to the H5 break placements.
        scene.classList.toggle('preview-ads', params.get('adPreview') === '1');
        for (const side of ['left', 'right']) {
            const column = document.createElement('div');
            column.className = 'ad-column ' + side;
            const slot = document.createElement('div');
            slot.id = 'ad-' + side;
            slot.className = 'ad-slot';
            column.append(slot);
            scene.append(column);
        }
    }
    byId('play').before(scene);
}
// The skin: the backoffice's choice for this game (Скинове), or the one asked for in the address.
const skin = previewSkin(params) ?? (flags ? await loadSkin(flags, info?.id ?? null) : DEFAULT_SKIN);
const palette = groupFor(gameId ?? '');
let table: CardTheme | null = null;
if (palette && info && skin === 'emerald') {
    try {
        const { prepareTable } = await import('./core/belotEmerald/sharedTable');
        table = await prepareTable(palette, info.name, info.id);
    } catch (error) {
        console.error('Card table could not load', error);
    }
}
// The page's UI material, decided once; every part gets it through the theme.
const look = pageLook(gameId, table, skin);
const topInset = playControls(Boolean(standalone), look, gameId !== 'super-rabbit');
const emerald = gameId === 'belot' && skin === 'emerald'
    ? import('./core/belotEmerald').catch(error => {
        console.error('Belot table could not load', error);
        return null;
    }) : null;
document.title = `${info?.name ?? 'Игра'} · Card Games`;
const online = offersOnline(info?.id ?? null,player,params,features?.multiplayer);
if (info && !params.get('server') && (info.id === 'tabla' || online)) {
    // The preview sits above the loader. Keep the loader until the stage and controls are ready.
    await beforePlay(info.id,info.name,info.online,online,player ? undefined : signIn);
}

// At a table of our server the page first looks for players: that is shown over the empty scene.
if (!standalone && info?.online && params.get('server')) revealGame();

// AdSense is for websites: the app builds of one game (mobile, operators) show no web ads.
// The flag „Google реклами“ (backoffice → Флагове) switches them off for everyone or for groups of players.
const ads = features ? GoogleAds.forPage({ allowed: features.ads }) : undefined;

App.play({ stageHost: byId('stage'), controls: byId('play-controls'), game: gameId, pack, topInset, linkMenu, ads, look })
    .then(async ({ app, game }) => {
        linkSound(app.injector.get(SOUND));
        const scene = document.querySelector<HTMLElement>('.play-scenery');
        if (scene) blendEdges(scene, app.stage);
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

/** Extend a narrow sample of each edge into the panorama, without copying the entire game every frame. */
function blendEdges(scene: HTMLElement, stage: Stage) {
    const edges = ['left', 'right'].map((side) => {
        const strip = document.createElement('canvas');
        strip.width = 16;
        strip.height = 96;
        strip.className = 'play-edge ' + side;
        scene.append(strip);
        return strip.getContext('2d');
    });
    let next = 0;
    stage.onResize(() => {
        next = 0;
        for (const ctx of edges) if (ctx) ctx.globalAlpha = 1;
    });
    // After Pixi's render (-25), before the browser clears the WebGL drawing buffer.
    stage.ticker.add(() => {
        const now = performance.now();
        if (now < next) return;
        next = now + 1500;
        const source = stage.canvas;
        if (!scene.clientWidth || !source.width || !source.height) return;
        const width = Math.max(1, Math.round(source.width * 0.045));
        edges.forEach((ctx, i) => {
            if (!ctx) return;
            ctx.drawImage(source, i ? source.width - width : 0, 0, width, source.height, 0, 0, ctx.canvas.width, ctx.canvas.height);
            // Average subsequent samples so moving objects do not flash in the margins.
            ctx.globalAlpha = 0.28;
        });
    }, undefined, -30);
}
