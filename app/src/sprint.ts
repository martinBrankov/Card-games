import { softwarePanels } from './playPanels';
import { playScenery } from './playScenery';
import { titleLogo } from './core/titleLogo';
import { gameInfo } from './core/game/catalog';
import { dialogCrest } from './core/dialogCrest';
import { currentPlayer } from './playerAccess';
// Standalone player for embedded browsers. The simulation and both renderers
// are shared with the catalog entry. No stage, asset manifest or GPU-to-GPU copy.
import { linkSound, playControls, revealGame, standaloneMenu } from './playControls';
import { pageLook } from './core/pageLook';
import { previewSkin } from '../../shared/gameSkin';
import { Sound } from './core/Sound';
import { ASSET_PACKS_URL } from './core/game/assetPacks';
import { SprintCanvas } from './components/SprintCanvas';
import type { ForestWorld } from './components/ForestWorld';
import { act, fresh, tick, score, type Action } from './game/forest-sprint/moves';
const player = await currentPlayer();
playScenery('forest-sprint');
const info = gameInfo('forest-sprint')!;
const nextRound = softwarePanels(info, player);

const sound = new Sound();
sound.autoUnlock();
const look = pageLook('forest-sprint', null, previewSkin());
playControls(false, look);
linkSound(sound);
document.getElementById('panel')!.append(dialogCrest());
const el = (id: string) => document.getElementById(id)!;
const track = el('track'),
    go = el('go') as HTMLButtonElement;
let state = fresh(Math.floor(Math.random() * 4294967296));
const menu = standaloneMenu(info, dialogCrest(), () => {
    nextRound();
    state = fresh(Math.floor(Math.random() * 4294967296));
    sound.ambience(null);
    display();
    paint();
});
let world: SprintCanvas | ForestWorld = new SprintCanvas(ASSET_PACKS_URL + 'forest-sprint/');
let last = 0,
    time = 0,
    best = 0;
try {
    best = Number(localStorage.getItem('forest-sprint.best')) || 0;
} catch {
    /* optional */
}
function resize() {
    world.resize(Math.max(1, track.clientWidth), Math.max(1, track.clientHeight));
}
function paint() {
    world.draw({ ...state, best, score: score(state) }, time);
}
function attach(next: typeof world) {
    const old = world;
    world = next;
    resize();
    paint();
    track.replaceChildren(world.canvas);
    if (old !== next) old.destroy();
}
function fallback() {
    if (!(world instanceof SprintCanvas)) attach(new SprintCanvas(ASSET_PACKS_URL + 'forest-sprint/'));
}
function display() {
    const running = state.phase === 'running',
        ready = state.phase === 'ready';
    el('panel').hidden = running;
    el('panel').classList.toggle('modal', !ready && !running);
    el('play-controls').inert = !ready && !running;
    el('logo').hidden = !ready;
    el('result').hidden = ready;
    for (const id of ['lives', 'metres', 'coins', 'pause']) el(id).hidden = !running;
    if (state.phase === 'over') {
        best = Math.max(best, score(state));
        try {
            localStorage.setItem('forest-sprint.best', String(best));
        } catch {
            /* optional */
        }
    }
    el('result').textContent = (state.phase === 'paused' ? 'Пауза' : 'Край') + ' · ' + score(state) + ' т. · Рекорд ' + best;
    go.textContent = ready ? 'СТАРТ' : state.phase === 'paused' ? 'ПРОДЪЛЖИ' : 'ОТНОВО';
    go.disabled = false;
}
function input(action: Action) {
    if (menu.open) return;
    const before = state;
    state = act(state, action);
    if (before.phase === 'over' && state.phase === 'running') nextRound();
    if (state.vy > 0 && before.vy <= 0) sound.play('jump');
    if (state.slide && !before.slide) sound.play('dash');
    sound.ambience(state.phase === 'running' ? 'wind' : null);
    display();
}
function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (menu.open) {
        requestAnimationFrame(frame);
        return;
    }
    if (state.phase === 'ready' || state.phase === 'running') {
        time += dt;
        const before = state;
        state = tick(state, dt);
        if (state.hearts < before.hearts) sound.play('error');
        else if (state.hearts > before.hearts) sound.play('heal');
        else if (state.coins > before.coins) sound.play('chip');
        if (state.phase === 'running' && !state.y) {
            if (before.y > 0) sound.play('land');
            else if (!state.slide && Math.floor(state.time * 4) !== Math.floor(before.time * 4)) sound.play('gravel');
        }
        if (state.hearts === 0) {
            sound.ambience(null);
            sound.play('lose');
            display();
        }
        el('metres').textContent = Math.floor(state.distance) + ' м';
        el('coin-count').textContent = String(state.coins);
        el('lives').textContent = '♥ ' + state.hearts;
        try {
            paint();
        } catch {
            fallback();
        }
    }
    requestAnimationFrame(frame);
}
go.onclick = () => input('start');
el('pause').onclick = () => input('pause');
let finger: PointerEvent | undefined;
track.onpointerdown = (e) => {
    finger = e;
    track.setPointerCapture(e.pointerId);
};
track.onpointercancel = () => (finger = undefined);
track.onpointerup = (e) => {
    if (!finger || finger.pointerId !== e.pointerId) return;
    const dx = e.clientX - finger.clientX,
        dy = e.clientY - finger.clientY;
    finger = undefined;
    input(
        state.phase !== 'running'
            ? 'start'
            : Math.max(Math.abs(dx), Math.abs(dy)) < 15
              ? 'up'
              : Math.abs(dx) > Math.abs(dy)
                ? dx < 0
                    ? 'left'
                    : 'right'
                : dy < 0
                  ? 'up'
                  : 'down',
    );
};
const keys: Record<string, Action> = {
    ArrowLeft: 'left',
    ArrowRight: 'right',
    ArrowUp: 'up',
    ArrowDown: 'down',
    KeyA: 'left',
    KeyD: 'right',
    KeyW: 'up',
    KeyS: 'down',
    Space: 'up',
    KeyP: 'pause',
    Escape: 'pause',
    Enter: 'start',
};
window.onkeydown = (e) => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !keys[e.code] || e.target instanceof HTMLAnchorElement || e.target instanceof HTMLButtonElement) return;
    e.preventDefault();
    input(state.phase !== 'running' && keys[e.code] === 'up' ? 'start' : keys[e.code]);
};
document.onvisibilitychange = () => {
    if (document.hidden && state.phase === 'running') input('pause');
};
attach(world);
display();
document.getElementById('play-controls')!.append(await titleLogo(gameInfo('forest-sprint')!.name, Boolean(look.glass)));
revealGame();
new ResizeObserver(() => {
    resize();
    paint();
}).observe(track);
requestAnimationFrame(frame);
if (new URLSearchParams(location.search).get('lite') !== '1') {
    void import('./components/ForestWorld')
        .then(({ ForestWorld }) => {
            const gpu = new ForestWorld(ASSET_PACKS_URL + 'forest-sprint/');
            gpu.canvas.addEventListener('webglcontextlost', fallback, { once: true });
            attach(gpu);
        })
        .catch(fallback);
}
