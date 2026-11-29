import './styles.css';
import { Core } from './core/Core';
import { Stage } from './stage/Stage';
import { Showcase } from './showcase/Showcase';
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

    const stage = await Stage.create(byId('stage'));

    const showcase = new Showcase(stage, core, stories, {
        toolbar: byId('toolbar'),
        actions: byId('actions'),
        log: byId('log'),
    });
    showcase.start();

    core.connect().catch((err: Error) => showcase.log(`connect ✗ ${err.message}`, 'err'));

    // Handy in the browser console
    Object.assign(globalThis, { core, stage, showcase });
}

boot().catch((err) => {
    console.error(err);
    document.body.insertAdjacentHTML(
        'beforeend',
        `<pre style="color:#f85149;padding:12px;white-space:pre-wrap">Грешка при стартиране:\n${String(err?.stack ?? err)}</pre>`,
    );
});
