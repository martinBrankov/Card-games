import { softwarePanels } from './playPanels';
import { playScenery } from './playScenery';
import { titleLogo } from './core/titleLogo';
import { gameInfo } from './core/game/catalog';
import { dialogCrest } from './core/dialogCrest';
import { currentPlayer } from './playerAccess';
import { createWorld, type ValleyRenderer } from './components/wild/World';
import { Interface } from './components/wild/interface';
import { fresh, pause, tick } from './game/wild/moves';
import { WILD_TEXTS } from './game/wild/config';
import { ASSET_PACKS_URL } from './core/game/assetPacks';

import { linkSound, playControls, revealGame, standaloneMenu } from './playControls';
import { pageLook } from './core/pageLook';
import { previewSkin } from '../../shared/gameSkin';
import { Sound } from './core/Sound';
const player = await currentPlayer();
playScenery('wild');
const info = gameInfo('wild')!;
const nextRound = softwarePanels(info, player);

const sound = new Sound();
sound.autoUnlock();
const look = pageLook('wild', null, previewSkin());
const topInset = playControls(false, look);
const nav = document.getElementById('play-controls')!;
linkSound(sound);
const page = document.querySelector('main')!;
let state = fresh();
let last = 0;
let dirty = true;
const menu = standaloneMenu(info, dialogCrest(), () => {
    nextRound();
    state = fresh();
    dirty = true;
});
const hud = new Interface((action) => {
    if (menu.open) return;
    if (action === 'restart') nextRound();
    state = action === 'restart' ? fresh() : pause(state);
    dirty = true;
}, dialogCrest(() => { dirty = true; }), WILD_TEXTS, look);
let world: ValleyRenderer | undefined;
try {
    world = createWorld(() => { dirty = true; }, ASSET_PACKS_URL + 'wild/');
    page.append(world.canvas);
} catch (error) {
    console.error(error);
}
const pad = hud.canvas;
pad.id = 'hud';
pad.setAttribute('aria-label', 'Дивият зов. Движение с WASD, лов с интервал, вой с E, пауза с P.');
page.append(pad);
function resize() {
    const w = page.clientWidth,
        h = page.clientHeight;
    if (!w || !h) return;
    world?.resize(w, h);
    const inset = Math.max(0, topInset() - page.getBoundingClientRect().top);
    pad.style.top = inset + 'px';
    nav.style.height = topInset() + 'px';
    pad.style.height = Math.max(1, h - inset) + 'px';
    hud.resize(w, Math.max(1, h - inset));
    dirty = true;
}
resize();
if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe(page);
else window.addEventListener('resize',resize);
const coords = (e: PointerEvent): [number, number, number] => {
    const rect = pad.getBoundingClientRect();
    return [e.pointerId, e.clientX - rect.x, e.clientY - rect.y];
};
pad.onpointerdown = (e) => {
    pad.setPointerCapture(e.pointerId);
    hud.down(...coords(e));
};
pad.onpointermove = (e) => hud.move(...coords(e));
pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = (e) => hud.up(e.pointerId);
pad.oncontextmenu = (e) => e.preventDefault();
function frame(now: number) {
    const dt = last ? Math.min(0.08, (now - last) / 1000) : 0;
    last = now;
    if (menu.open) {
        requestAnimationFrame(frame);
        return;
    }
    if (dirty || (!hud.modal && hud.started)) {
        if (hud.started) {
            const previous = state;
            state = tick(state, dt, hud.read(dt));
            if (state.howl > previous.howl) sound.play('howl');
            if (state.phase === 'won' && previous.phase !== 'won') sound.play('win');
            else if (state.kills[0] > previous.kills[0]) sound.play('chip');
        }
        world?.draw(state);
        hud.draw(state, world, !world);
        const blocked = !!hud.modal;
        if (nav.inert !== blocked) {
            nav.inert = blocked;
            if (world) world.canvas.style.filter = blocked ? 'blur(4px)' : '';
        }
        dirty = false;
    } else if (!hud.started && hud.animatingHint) {
        hud.draw(state, world, !world);
    }
    requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
document.getElementById('play-controls')!.append(await titleLogo(gameInfo('wild')!.name, Boolean(look.glass)));
revealGame();
