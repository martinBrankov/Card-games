import './play.css';
import { App } from './core/App';
import { gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';

/** play.html?game=santase&pack=blue-night — one game, full screen. */

function byId<T extends HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) throw new Error(`#${id} missing in play.html`);
    return el as T;
}

/** Icons of the full-screen button: corners pointing out (go full screen) and in (leave it). */
const FULLSCREEN_ICONS = {
    enter: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.5 5.5v-4h4M10.5 1.5h4v4M14.5 10.5v4h-4M5.5 14.5h-4v-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    leave: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5.5 1.5v4h-4M14.5 5.5h-4v-4M10.5 14.5v-4h4M1.5 10.5h4v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};
/** Where a page cannot go full screen by itself (Safari on iPhone): how to get there instead. */
const FULLSCREEN_TIP = 'На iPhone: бутон „Сподели“ → „Добави към началния екран“. Оттам играта се отваря на цял екран.';
const TIP_MS = 6000;

/** The Fullscreen API with the WebKit prefix of older Safari / iPad. */
interface PrefixedDocument extends Document {
    webkitFullscreenEnabled?: boolean;
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
}
interface PrefixedElement extends HTMLElement {
    webkitRequestFullscreen?: () => Promise<void> | void;
}

/** True when the page already fills the screen: opened from the home screen (standalone / fullscreen display). */
function runsStandalone(): boolean {
    return matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** The element shown full screen now, if any. */
function fullscreenElement(): Element | null {
    return document.fullscreenElement ?? (document as PrefixedDocument).webkitFullscreenElement ?? null;
}

/** Enters full screen (the whole page: the bar stays, so the button can leave it again) or leaves it. */
function toggleFullscreen(): void {
    const doc = document as PrefixedDocument;
    const root = document.documentElement as PrefixedElement;
    const result = fullscreenElement()
        ? (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
        : (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.());
    Promise.resolve(result).catch((error: unknown) => console.warn('full screen refused', error));
}

/** Shows a short hint under the bar for a few seconds (tap hides it). */
function showTip(text: string): void {
    const tip = byId('play-tip');
    tip.textContent = text;
    tip.classList.add('show');
    tip.onclick = () => tip.classList.remove('show');
    window.setTimeout(() => tip.classList.remove('show'), TIP_MS);
}

/** The ⛶ button of the bar: full screen where the browser allows it, a hint where it does not (iPhone), hidden when the page already runs from the home screen. */
function setupFullscreen(button: HTMLButtonElement): void {
    if (runsStandalone()) {
        button.hidden = true;
        return;
    }
    const doc = document as PrefixedDocument;
    const enabled = document.fullscreenEnabled || doc.webkitFullscreenEnabled === true;
    const show = () => {
        const on = fullscreenElement() !== null;
        button.innerHTML = on ? FULLSCREEN_ICONS.leave : FULLSCREEN_ICONS.enter;
        button.title = on ? 'Изход от цял екран' : 'Цял екран';
        button.setAttribute('aria-label', button.title);
    };
    button.onclick = () => (enabled ? toggleFullscreen() : showTip(FULLSCREEN_TIP));
    document.addEventListener('fullscreenchange', show);
    document.addEventListener('webkitfullscreenchange', show);
    show();
}

setupFullscreen(byId<HTMLButtonElement>('fullscreen'));

const params = new URLSearchParams(location.search);
declare const __SINGLE_GAME__: string | undefined;
const standalone = typeof __SINGLE_GAME__ === 'string' ? __SINGLE_GAME__ : undefined;
const gameId = standalone || params.get('game');
const pack = standalone ? null : params.get('pack');
const info = gameInfo(gameId ?? '');
byId('title').textContent = info?.name ?? 'Игра';
// opened from the lobby (lobby/, `from=lobby`): „‹ Игри“ goes back there, with the same version
if (params.get('from') === 'lobby') {
    const version = params.get('v');
    byId<HTMLAnchorElement>('back').href = `./lobby/${version ? `?v=${encodeURIComponent(version)}` : ''}`;
}
document.title = `${info?.name ?? 'Игра'} · Card Games`;

App.play({ stageHost: byId('stage'), game: gameId, pack })
    .then(({ app, game }) => {
        byId<HTMLButtonElement>('restart').onclick = () => game.commands.emit('restart');
        const sound = app.injector.get(SOUND);
        const mute = byId<HTMLButtonElement>('mute');
        const show = () => (mute.textContent = sound.muted ? '🔇' : '🔊');
        mute.onclick = () => (sound.muted = !sound.muted);
        sound.onMuteChange(show);
        show();
    })
    .catch((error: unknown) => {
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
        byId('stage').append(pre);
    });
