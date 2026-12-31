import { cssEffects, dialogWhiteOf, interactions, lightText, markPageLook, rimStrength, savedGlassStyles, type UiLook } from './core/pageLook';
import './playControls.css';
import type { Sound } from './core/Sound';

// Keep layout measurable while hidden, then reveal the controls with the first painted scene. Never before it: what the
// page asks meanwhile (`TablePanel`: looking for players, bots, no connection) lies over the loader.
export function revealGame() {
    requestAnimationFrame(() => requestAnimationFrame(() => {
        document.body.classList.remove('game-loading');
        window.setTimeout(() => document.getElementById('game-loader')?.remove(), 250);
    }));
}

/** The loader of the page again, over the blurred and darkened last scene: the one the player went to is still loading. */
export function sceneLoader(busy: boolean) {
    if (document.body.classList.contains('game-loading')) return; // the page's own loader is still there
    const shown = document.getElementById('scene-loader');
    if (!busy) return shown?.remove();
    if (shown || !loader) return;
    const over = loader.cloneNode(true) as HTMLElement;
    over.id = 'scene-loader';
    document.body.append(over);
}
const loader = document.getElementById('game-loader');

export function byId<T extends HTMLElement>(id: string): T {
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
let tipTimer: number | undefined;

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

/** Enters full screen (the whole page: the controls stay, so the button can leave it again) or leaves it. */
function toggleFullscreen(): void {
    const doc = document as PrefixedDocument;
    const root = document.documentElement as PrefixedElement;
    const result = fullscreenElement()
        ? (document.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())
        : (root.requestFullscreen?.({ navigationUI: 'hide' }) ?? root.webkitRequestFullscreen?.());
    Promise.resolve(result).catch((error: unknown) => console.warn('full screen refused', error));
}

/** Shows a short hint under the controls for a few seconds (tap hides it). */
function showTip(text: string): void {
    const tip = byId('play-tip');
    tip.textContent = text;
    tip.classList.add('show');
    tip.onclick = () => tip.classList.remove('show');
    window.clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => tip.classList.remove('show'), TIP_MS);
}

/** The ⛶ button: full screen where the browser allows it, a hint where it does not (iPhone), hidden when the page already runs from the home screen. */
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

/** The page's HTML controls (lobby, menu, sound, full screen) in the page's look; returns the scene's top inset. */
export function playControls(standalone = false, look: UiLook, showPause = true) {
    markPageLook(look);
    const styles = look.glass?.styles ?? savedGlassStyles();
    const style = document.documentElement.style;
    const popup = styles.active.normal;
    style.setProperty('--popup-tint', lightText(popup.text) ? 'rgb(20 20 20 / 74%)' : 'rgb(255 255 255 / ' + dialogWhiteOf(popup) + '%)');
    for (const state of interactions) {
        const look = styles.active[state];
        const prefix = '--' + state + '-';
        style.setProperty(prefix + 'text', look.text);
        style.setProperty(prefix + 'text-alpha', look.textAlpha + '%');
        const effects = cssEffects(look, look.textAlpha / 100);
        style.setProperty(prefix + 'shadow', effects.shadow);
        style.setProperty(prefix + 'icon-shadow', cssEffects(look).shadow);
        style.setProperty(prefix + 'stroke', effects.stroke);
        style.setProperty(prefix + 'radius', look.radius + 'px');
        style.setProperty(prefix + 'blur', look.blur + 'px');
        style.setProperty(prefix + 'white', look.white + '%');
        style.setProperty(prefix + 'opacity', String(look.opacity / 100));
        style.setProperty(prefix + 'rim', String((.56 + look.emphasis * .004) * rimStrength(state)));
        if (state === 'disabled') style.setProperty('--disabled-edge', String(232 / 255 * rimStrength(state)));
    }
    const controls = document.createElement('nav');
    controls.id = 'play-controls';
    // The Emerald table's header (round buttons, a bar) for the table and for glass: `card-table` is geometry only.
    if (look.tableLayout) controls.classList.add('card-table');
    controls.setAttribute('aria-label', 'Управление на играта');
    const iconStroke = look.table?.palette.adventure ? 2.1 : 1.75;
    controls.innerHTML = `
        <div class="play-navigation">
            <a class="play-control" id="back" href="./lobby/" title="Към лобито" aria-label="Към лобито">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5M5 9v11h5v-6h4v6h5V9"/></svg>
            </a>
            <button class="play-control" id="game-menu" type="button" aria-label="Меню на играта" title="Меню на играта" hidden>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="${iconStroke}" d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
        </div>
        <div class="play-options">
            <button class="play-control" id="mute" type="button" aria-label="Звук" title="Звук" disabled>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path stroke-width="${iconStroke}" d="M3 9h4l5-4v14l-5-4H3z"/>
                    <path stroke-width="${iconStroke}" class="waves" d="M15.5 8.5a5 5 0 0 1 0 7M18 5a9.5 9.5 0 0 1 0 14"/>
                    <path stroke-width="${iconStroke}" class="silent" d="m16 9 6 6m0-6-6 6"/>
                </svg>
            </button>
            <button class="play-control" id="fullscreen" type="button" title="Цял екран" aria-label="Цял екран"></button>
        </div>
        <div id="play-tip" role="status"></div>`;
    if (look.table?.palette.adventure) {
        controls.classList.add('adventure');
    }
    if (look.table?.palette.adventure && look.table.palette.pauses) {
        controls.classList.add('pauses');
    }
    if (showPause && controls.classList.contains('pauses')) {
        const pause = document.createElement('button');
        pause.id = 'adventure-pause';
        pause.className = 'play-control';
        pause.type = 'button';
        pause.title = 'Пауза';
        pause.setAttribute('aria-label', pause.title);
        pause.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.5v13m9-13v13" stroke-width="4.5"/></svg>';
        pause.onclick = () => {
            const handler = look.navigation?.pause;
            if (handler) handler();
            else byId('game-menu').click(); // Sky Bridges pauses through its menu.
        };
        controls.querySelector('.play-options')!.append(pause);
    }
    document.body.append(controls);
    const home = byId<HTMLAnchorElement>('back');
    const version = new URLSearchParams(location.search).get('v');
    const lobby = standalone ? 'https://martinbrankov.github.io/Card-games/lobby/' : './lobby/';
    home.href = version ? `${lobby}?v=${encodeURIComponent(version)}` : lobby;
    // Under the card theme the lobby is an item of the game's menu („Към лобито“, Modal), like Belot's table: the bar
    // keeps the menu, the title, the sound and full screen (Martin: „хоум бутона го вкарай в бургер менюто, както е на
    // белот, за всички игри“). The hidden link stays in the page: the menu's item follows it (`navigation.home`).
    if (look.tableLayout) home.hidden = true;
    const full = byId<HTMLButtonElement>('fullscreen');
    setupFullscreen(full);
    if (look.tableLayout) look.navigation = {
        fullscreenLabel: () => full.hidden ? '' : full.title,
        fullscreen: () => full.click(),
        sound: look.table?.palette.pauses ? {
            label: () => byId('mute').title,
            toggle: () => byId('mute').click(),
        } : undefined,
        home: () => home.click(),
        resumeLabel: 'Продължи',
        homeLabel: home.title,
    };
    return () => {
        if (document.body.classList.contains('watching')) {
            // Reserve the clock row even between turns, so the board never jumps.
            return Math.ceil(controls.getBoundingClientRect().bottom) + 25;
        }
        return Math.ceil((look.tableLayout ? controls : home).getBoundingClientRect().bottom);
    };
}

export function linkSound(sound: Sound): void {
    const mute = byId<HTMLButtonElement>('mute');
    mute.disabled = false;
    const show = () => {
        mute.title = sound.muted ? 'Включи звука' : 'Изключи звука';
        mute.setAttribute('aria-label', 'Звук');
        mute.setAttribute('aria-pressed', String(!sound.muted));
    };
    mute.onclick = () => {
        sound.muted = !sound.muted;
        if (!sound.muted) sound.play('notify');
    };
    byId('game-menu').addEventListener('click', () => sound.play('open'));
    document.addEventListener('fullscreenchange', () => sound.play(fullscreenElement() ? 'open' : 'back'));
    sound.onMuteChange(show);
    show();
}

export let menuRestart: (() => void) | undefined;

/** The same shortcut opens a native game menu or the shared rules menu. */
export function linkMenu(open: () => void, restart?: () => void): void {
    menuRestart = restart;
    const menu = byId<HTMLButtonElement>('game-menu');
    menu.onclick = open;
    menu.hidden = false;
}

/** The two lightweight players run without a Pixi stage. */
export function standaloneMenu(game: { name: string; rules: readonly string[] }, crest: HTMLCanvasElement, restart: () => void) {
    const dialog = document.createElement('dialog');
    dialog.className = 'player-menu';
    dialog.setAttribute('aria-labelledby', 'menu-heading');
    const heading = document.createElement('h2');
    heading.id = 'menu-heading';
    const rules = document.createElement('button');
    rules.textContent = 'Правила';
    const text = document.createElement('div');
    text.textContent = game.rules.join('\n\n');
    text.tabIndex = 0;
    const back = document.createElement('button');
    back.textContent = 'Назад';
    const replay = document.createElement('button');
    replay.textContent = 'Нова игра';
    replay.onclick = () => {
        dialog.close();
        restart();
    };
    dialog.append(crest, heading, replay, rules, text, back);
    document.body.append(dialog);

    const show = (reading: boolean) => {
        heading.textContent = reading ? 'Правила' : game.name;
        replay.hidden = reading;
        rules.hidden = reading;
        text.hidden = !reading;
        text.scrollTop = 0;
        (reading ? back : replay).focus();
    };
    rules.onclick = () => show(true);
    back.onclick = () => text.hidden ? dialog.close() : show(false);
    dialog.oncancel = event => {
        event.preventDefault();
        back.click();
    };
    dialog.onkeydown = event => event.stopPropagation();
    linkMenu(() => {
        dialog.showModal();
        show(false);
    }, restart);
    return dialog;
}
