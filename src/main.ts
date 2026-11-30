import './styles.css';
import { Core } from './core/Core';
import { Stage } from './stage/Stage';
import { Showcase } from './showcase/Showcase';
import { UpdateChecker } from './core/UpdateChecker';
import { TextInput } from './components/input/TextInput';
import { Button } from './components/button/Button';
import { installMockGame } from './net/mockGame';
import { sound } from './core/Sound';
import { stories } from './showcase/stories';

function byId(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`#${id} missing in index.html`);
    return el;
}

async function boot(): Promise<void> {
    // Real backend:  …/index.html?ws=wss://example.com/ws
    // Default:       in-memory mock server
    const params = new URLSearchParams(location.search);
    const wsUrl = params.get('ws');

    const core = new Core(wsUrl ? { url: wsUrl } : { mock: true, debug: import.meta.env.DEV });
    if (core.mock) installMockGame(core.mock); // fake chat + lobby server

    // Sounds: unlock on first tap, click on every button press
    sound.autoUnlock();
    Button.onAnyPress = () => sound.play('click');

    const stage = await Stage.create(byId('stage'));

    const showcase = new Showcase(stage, core, stories, {
        toolbar: byId('toolbar'),
        actions: byId('actions'),
        log: byId('log'),
    });
    showcase.start();

    const muteBtn = showcase.addToolbarButton(sound.muted ? '🔇' : '🔊', 'Звук', () => {
        sound.muted = !sound.muted;
    });
    sound.onMuteChange((m) => (muteBtn.textContent = m ? '🔇' : '🔊'));

    core.connect().catch((err: Error) => showcase.log(`connect ✗ ${err.message}`, 'err'));

    // Auto-update: when a newer build is deployed, reload (not while typing)
    const built = new Date(__APP_BUILT_AT__);
    showcase.setInfo(`build ${__APP_VERSION__.slice(0, 7)} · ${built.toTimeString().slice(0, 5)}`);
    const updater = new UpdateChecker({
        current: __APP_VERSION__,
        canReload: () => !TextInput.focused,
        onUpdate: (next) => {
            showcase.log(`нова версия ${next.slice(0, 7)} – обновявам`, 'sys');
            showBanner('Нова версия · обновявам…');
        },
    });
    updater.start();

    // Handy in the browser console
    Object.assign(globalThis, { core, stage, showcase, updater, sound });
}

function showBanner(text: string): void {
    const el = document.createElement('div');
    el.id = 'update-banner';
    el.textContent = text;
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('show'));
}

boot().catch((err) => {
    console.error(err);
    document.body.insertAdjacentHTML(
        'beforeend',
        `<pre style="color:#f85149;padding:12px;white-space:pre-wrap">Грешка при стартиране:\n${String(err?.stack ?? err)}</pre>`,
    );
});
