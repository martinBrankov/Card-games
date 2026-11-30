import { loadPackIndex, loadPackManifest, type AssetPackManifest } from '../../core/game/assetPacks';
import { GAMES, type GameInfo } from '../../core/game/catalog';
import { h } from '../dom';
import { playUrl, showcaseUrl } from '../links';
import { packPreview } from './assets';

/** The finished games: rules, asset pack choice, play links. */
export function gamesView(): HTMLElement {
    return h(
        'div',
        { class: 'view' },
        h('h1', {}, 'Игри'),
        h('p', { class: 'lead' }, 'Готовите игри. Избери пакет с асети и натисни „Играй“: играта се отваря на цял екран.'),
        ...GAMES.map(gameCard),
    );
}

function gameCard(game: GameInfo): HTMLElement {
    const play = h('a', { class: 'button primary big', href: playUrl(game.id, game.defaultPack) }, '▶ Играй');
    const preview = h('div', { class: 'pack-preview-slot' });
    const select = h('select', { class: 'pack-select', 'aria-label': 'Пакет с асети' }, h('option', { value: game.defaultPack }, game.defaultPack));
    const showPack = async (packId: string) => {
        play.setAttribute('href', playUrl(game.id, packId));
        const manifest = await loadPackManifest(packId).catch(() => null);
        preview.replaceChildren(manifest ? packPreview(manifest) : h('span', { class: 'muted' }, 'пакетът не се зареди'));
    };
    select.addEventListener('change', () => void showPack(select.value));
    void fillPackSelect(select, game.defaultPack).then(() => showPack(select.value));

    return h(
        'section',
        { class: 'card game-card' },
        h('div', { class: 'game-head' }, h('h2', {}, game.name), h('span', { class: 'muted' }, game.tagline)),
        h('p', {}, game.description),
        h('ul', { class: 'rules' }, ...game.rules.map((rule) => h('li', {}, rule))),
        h('div', { class: 'label' }, 'Пакет с асети'),
        select,
        preview,
        h('div', { class: 'actions' }, play, h('a', { class: 'button', href: showcaseUrl(game.id) }, 'В showcase'), h('a', { class: 'button', href: `#/packages/game/${game.id}` }, 'Код на играта')),
    );
}

async function fillPackSelect(select: HTMLSelectElement, selected: string): Promise<void> {
    const index = await loadPackIndex().catch(() => null);
    if (!index) return;
    const manifests = await Promise.all(index.packs.map((id) => loadPackManifest(id).catch(() => null)));
    select.replaceChildren(
        ...manifests
            .filter((m): m is AssetPackManifest => m !== null)
            .map((m) => h('option', { value: m.id, selected: m.id === selected }, `${m.name}${m.id === selected ? ' (по подразбиране)' : ''}`)),
    );
}
