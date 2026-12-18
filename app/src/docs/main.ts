import './docs.css';
import { adminSignOut, requireAdmin } from '../../../shared/adminGate';
import { UpdateChecker } from '../core/UpdateChecker';
import { h } from './dom';
import type { DocsModel } from './model';
import { parseRoute, type Route } from './router';
import { assetsView, packView } from './views/assets';
import { gamesView } from './views/games';
import { guideView } from './views/guide';
import { overviewView } from './views/overview';
import { DocsIndex, crumbs, fileView, itemView, packageView, packagesView, symbolView } from './views/packages';

/**
 * The docs site (index.html): architecture overview, a package → item → class → code
 * explorer generated from src/, the games, the asset packs and the written guide (docs/*.md).
 * Only for admins (shared/adminGate.ts): nothing is shown before one has signed in.
 */

const content = document.getElementById('content')!;
const tabs = document.querySelectorAll<HTMLAnchorElement>('#tabs a[data-tab]');

let index: Promise<DocsIndex> | null = null;

/** The code model is big, so it loads only when the explorer is opened. */
function loadIndex(): Promise<DocsIndex> {
    index ??= import('virtual:docs-model').then((m) => new DocsIndex(m.default as DocsModel));
    return index;
}

async function render(): Promise<void> {
    const route = parseRoute(location.hash);
    for (const tab of tabs) tab.classList.toggle('active', tab.dataset.tab === route.page);
    // on a phone the tabs scroll sideways: keep the open one in sight
    [...tabs].find((tab) => tab.dataset.tab === route.page)?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    content.replaceChildren(h('p', { class: 'muted loading' }, 'Зареждам…'));
    const view = await viewFor(route).catch((error: unknown) => h('pre', { class: 'error' }, String(error)));
    content.replaceChildren(view);
    window.scrollTo(0, 0);
}

async function viewFor(route: Route): Promise<HTMLElement> {
    switch (route.page) {
        case 'overview':
            return overviewView();
        case 'games':
            return gamesView();
        case 'assets':
            return route.pack ? packView(route.pack) : assetsView();
        case 'packages':
            return explorerView(route, await loadIndex());
        case 'guide':
            return guideView(route.doc);
    }
}

function explorerView(route: Extract<Route, { page: 'packages' }>, docs: DocsIndex): HTMLElement {
    const pkg = docs.model.packages.find((p) => p.id === route.pkg);
    if (!pkg) return packagesView(docs);
    const item = pkg.items.find((i) => i.id === route.item);
    if (!item) return packageView(pkg);
    if (route.file) {
        const file = item.files.find((f) => f.path.endsWith(`/${route.file}`));
        if (file) return fileView(docs, pkg, item, file);
    }
    for (const file of item.files) {
        const symbol = file.symbols.find((s) => s.name === route.symbol);
        if (symbol) return symbolView(docs, pkg, item, file, symbol);
    }
    return route.symbol ? notFound(route.symbol) : itemView(docs, pkg, item);
}

function notFound(name: string): HTMLElement {
    return h('div', { class: 'view' }, crumbs([['Пакети', '#/packages'], [name, null]]), h('p', {}, `Няма „${name}“.`));
}

/** The admin's name and a sign-out in the header. */
function signedIn(name: string): void {
    const exit = h('button', { type: 'button', class: 'admin-exit', title: 'Изход от админ профила' }, `${name} · Изход`);
    exit.addEventListener('click', () => void adminSignOut());
    document.querySelector('.top-row')?.append(exit);
}

const admin = await requireAdmin('Документацията');
if (admin) signedIn(admin.name);
window.addEventListener('hashchange', () => void render());
void render();

new UpdateChecker({
    current: __APP_VERSION__,
    onUpdate: () => document.body.append(h('div', { id: 'update-banner', class: 'show' }, 'Нова версия · обновявам…')),
}).start();
document.getElementById('build')!.textContent = `build ${__APP_VERSION__.slice(0, 7)}`;
