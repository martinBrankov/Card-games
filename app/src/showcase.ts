import { requirePlayer } from './playerAccess';
import './styles.css';
import { App } from './core/App';

await requirePlayer();

function byId(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) throw new Error(`#${id} missing in showcase.html`);
    return el;
}

// Real backend:  …/showcase.html?ws=wss://example.com/ws   ·   default: in-memory mock server
const wsUrl = new URLSearchParams(location.search).get('ws') || null;

App.start({
    stageHost: byId('stage'),
    toolbar: byId('toolbar'),
    actions: byId('actions'),
    log: byId('log'),
    wsUrl,
}).catch((err) => {
    console.error(err);
    document.body.insertAdjacentHTML(
        'beforeend',
        `<pre style="color:#f85149;padding:12px;white-space:pre-wrap">Грешка при стартиране:\n${String(err?.stack ?? err)}</pre>`,
    );
});
