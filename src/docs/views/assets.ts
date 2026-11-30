import { ASSET_PACKS_URL, loadPackIndex, loadPackManifest, type AssetPackIndex, type AssetPackManifest } from '../../core/game/assetPacks';
import { GAMES } from '../../core/game/catalog';
import { h } from '../dom';
import { playUrl } from '../links';

const ROLE_ORDER = ['table', 'board', 'cardBack', 'opponent'];

/** Asset packs: where they live, what roles they fill, and a preview of each. */
export function assetsView(): HTMLElement {
    const list = h('div', {}, h('p', { class: 'muted' }, 'Зареждам пакетите…'));
    void fillPacks(list);
    return h(
        'div',
        { class: 'view' },
        h('h1', {}, 'Асети'),
        h('p', { class: 'lead' }, 'Асетите се пазят отделно от кода, в пакети. Всяка игра избира кой пакет да зареди; смяната на пакета пребоядисва масата, без да се пипа код.'),
        h(
            'section',
            { class: 'card' },
            h('h2', {}, 'Как работи'),
            h(
                'ol',
                { class: 'steps' },
                h('li', {}, h('code', {}, `public/${ASSET_PACKS_URL}index.json`), ' – списък на пакетите и какво значи всяка роля.'),
                h('li', {}, h('code', {}, '<пакет>/pack.json'), ' – име, описание и роля → файл.'),
                h('li', {}, 'Играта казва кой пакет иска (', h('code', {}, 'config.assetPack'), ') и кои роли ползва (', h('code', {}, 'factory.assetRoles'), ').'),
                h('li', {}, 'Core чете pack.json и зарежда файловете под имена ', h('code', {}, 'пакет/роля'), '. Компонентите получават тези имена в настройките си.'),
            ),
            h(
                'div',
                { class: 'chips' },
                h('a', { class: 'chip link mono', href: '#/packages/core/game/AssetPackManifest' }, 'assetPacks.ts'),
                h('a', { class: 'chip link mono', href: '#/packages/core/game/ContainerGameHost' }, 'ContainerGameHost'),
                h('a', { class: 'chip link mono', href: '#/packages/game/base/GameFactory' }, 'GameFactory'),
            ),
        ),
        list,
    );
}

async function fillPacks(into: HTMLElement): Promise<void> {
    const index = await loadPackIndex().catch(() => null);
    if (!index) return void into.replaceChildren(h('p', { class: 'muted' }, 'Не успях да заредя index.json.'));
    const manifests = await Promise.all(index.packs.map((id) => loadPackManifest(id).catch(() => null)));
    into.replaceChildren(rolesCard(index), ...manifests.filter((m): m is AssetPackManifest => m !== null).map(packCard));
}

function rolesCard(index: AssetPackIndex): HTMLElement {
    return h(
        'section',
        { class: 'card' },
        h('h2', {}, 'Роли'),
        ...Object.entries(index.roles).map(([role, text]) => h('div', { class: 'row' }, h('code', {}, role), h('span', { class: 'muted' }, ` ${text}`))),
    );
}

function packCard(pack: AssetPackManifest): HTMLElement {
    return h(
        'section',
        { class: 'card' },
        h('div', { class: 'game-head' }, h('h2', {}, pack.name), h('span', { class: 'mono muted' }, pack.id)),
        h('p', {}, pack.description),
        packPreview(pack),
        h('div', { class: 'mono small muted' }, ...Object.entries(pack.assets).map(([role, file]) => h('div', {}, `${role} → ${pack.id}/${file}`))),
        h('div', { class: 'actions' }, ...GAMES.map((game) => h('a', { class: 'button', href: playUrl(game.id, pack.id) }, `▶ ${game.name}`))),
    );
}

/** The pack's pictures, side by side with their roles. */
export function packPreview(pack: AssetPackManifest): HTMLElement {
    const order = (role: string) => (ROLE_ORDER.includes(role) ? ROLE_ORDER.indexOf(role) : ROLE_ORDER.length);
    const roles = Object.keys(pack.urls).sort((a, b) => order(a) - order(b));
    return h(
        'div',
        { class: 'pack-preview' },
        ...roles.map((role) => h('figure', { class: `role-${role}` }, h('img', { src: pack.urls[role], alt: role, loading: 'lazy' }), h('figcaption', {}, role))),
    );
}
