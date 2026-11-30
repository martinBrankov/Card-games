import { ASSET_PACKS_URL, deckFaces, describeRole, faceOfRole, faceOrder, loadPackIndex, loadPackManifest, type AssetDeck, type AssetPackIndex, type AssetPackManifest } from '../../core/game/assetPacks';
import { GAMES } from '../../core/game/catalog';
import { h } from '../dom';
import { playUrl } from '../links';
import { crumbs } from './packages';

/**
 *   #/assets          every pack with all its role pictures
 *   #/assets/<pack>   every file of one pack (roles, the deck, extras), each opens full size
 */

const ROLE_ORDER = ['table', 'board', 'cardBack', 'opponent'];

/** One picture of a pack: a role or an extra file. */
interface AssetFile {
    name: string;
    url: string;
    path: string;
    note: string;
    role: boolean;
    /** A card face role (card7C…): shown together as the deck. */
    face: boolean;
}

// ---------------------------------------------------------------- level 1: all packs

export function assetsView(): HTMLElement {
    const list = h('div', {}, h('p', { class: 'muted' }, 'Зареждам пакетите…'));
    void loadAll().then(
        ({ index, packs }) => list.replaceChildren(summary(packs), rolesCard(index), ...packs.map((pack) => packCard(pack, index))),
        () => list.replaceChildren(h('p', { class: 'muted' }, 'Не успях да заредя index.json.')),
    );
    return h(
        'div',
        { class: 'view' },
        h('h1', {}, 'Асети'),
        h('p', { class: 'lead' }, 'Асетите се пазят отделно от кода, в пакети. Всяка игра избира кой пакет да зареди; смяната на пакета пребоядисва масата, без да се пипа код.'),
        howItWorks(),
        list,
    );
}

async function loadAll(): Promise<{ index: AssetPackIndex; packs: AssetPackManifest[] }> {
    const index = await loadPackIndex();
    const packs = await Promise.all(index.packs.map((id) => loadPackManifest(id).catch(() => null)));
    return { index, packs: packs.filter((p): p is AssetPackManifest => p !== null) };
}

function howItWorks(): HTMLElement {
    return h(
        'section',
        { class: 'card' },
        h('h2', {}, 'Как работи'),
        h(
            'ol',
            { class: 'steps' },
            h('li', {}, h('code', {}, `public/${ASSET_PACKS_URL}index.json`), ' – списък на пакетите и какво значи всяка роля.'),
            h('li', {}, h('code', {}, '<пакет>/pack.json'), ' – име, описание, роля → файл и други файлове.'),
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
    );
}

function summary(packs: AssetPackManifest[]): HTMLElement {
    const files = packs.reduce((n, p) => n + filesOf(p).length, 0);
    return h(
        'div',
        { class: 'chips' },
        h('span', { class: 'chip' }, `${packs.length} пакета · ${files} файла`),
        ...packs.map((p) => h('a', { class: 'chip link', href: `#/assets/${p.id}` }, `${p.name} · ${filesOf(p).length}`)),
    );
}

function rolesCard(index: AssetPackIndex): HTMLElement {
    return h(
        'section',
        { class: 'card' },
        h('h2', {}, 'Роли'),
        ...Object.entries(index.roles).map(([role, text]) => h('div', { class: 'row' }, h('code', {}, role), h('span', { class: 'muted' }, ` ${text}`))),
    );
}

function packCard(pack: AssetPackManifest, index: AssetPackIndex): HTMLElement {
    const files = filesOf(pack);
    const roles = files.filter((f) => f.role && !f.face);
    const faces = files.filter((f) => f.face);
    const extras = files.filter((f) => !f.role).length;
    return h(
        'section',
        { class: 'card' },
        h('div', { class: 'game-head' }, h('h2', {}, pack.name), h('span', { class: 'mono muted' }, pack.id)),
        h('p', {}, pack.description),
        ...skinInfo(pack),
        h('div', { class: 'asset-grid' }, ...roles.map((file) => tile(file, index))),
        faces.length ? h('h3', { class: 'deck-title' }, 'Тестета') : null,
        faces.length ? deckSection(pack, faces, index) : null,
        h(
            'div',
            { class: 'actions' },
            h('a', { class: 'button primary', href: `#/assets/${pack.id}` }, `Всички файлове · ${files.length}${extras ? ` (още ${extras})` : ''}`),
            ...GAMES.map((game) => h('a', { class: 'button', href: playUrl(game.id, pack.id) }, `▶ ${game.name}`)),
        ),
    );
}

// ---------------------------------------------------------------- level 2: one pack, every file

export function packView(packId: string): HTMLElement {
    const body = h('div', {}, h('p', { class: 'muted' }, 'Зареждам пакета…'));
    void Promise.all([loadPackIndex(), loadPackManifest(packId)]).then(
        ([index, pack]) => body.replaceChildren(...packDetails(pack, index)),
        () => body.replaceChildren(h('p', { class: 'muted' }, `Няма пакет „${packId}“.`)),
    );
    return h('div', { class: 'view' }, crumbs([['Асети', '#/assets'], [packId, null]]), body);
}

function packDetails(pack: AssetPackManifest, index: AssetPackIndex): HTMLElement[] {
    const files = filesOf(pack);
    const roles = files.filter((f) => f.role && !f.face);
    const faces = files.filter((f) => f.face);
    const extras = files.filter((f) => !f.role);
    return [
        h('div', { class: 'title-row' }, h('h1', {}, pack.name), h('span', { class: 'mono muted' }, pack.id)),
        h('p', { class: 'lead' }, pack.description),
        ...skinInfo(pack),
        h('div', { class: 'actions' }, ...GAMES.map((game) => h('a', { class: 'button', href: playUrl(game.id, pack.id) }, `▶ ${game.name}`))),
        h(
            'section',
            { class: 'card' },
            h('h2', {}, `Роли · ${roles.length}`),
            h('p', { class: 'muted small' }, 'Тези файлове игрите зареждат. Докосни картинка, за да я видиш в цял размер.'),
            h('div', { class: 'asset-grid' }, ...roles.map((file) => tile(file, index))),
        ),
        ...(faces.length
            ? [
                  h(
                      'section',
                      { class: 'card' },
                      h('h2', {}, `Тестета · ${faces.length} карти`),
                      h('p', { class: 'muted small' }, 'Лицата на картите (роли card2C … cardAS). Всяка игра зарежда само картите на своето тесте; ако пакетът ги няма, картите се рисуват.'),
                      deckSection(pack, faces, index),
                  ),
              ]
            : []),
        ...groupExtras(extras).map(([group, list]) =>
            h(
                'section',
                { class: 'card' },
                h('h2', {}, `${group} · ${list.length}`),
                h('p', { class: 'muted small' }, 'Пазят се с пакета, но още не се ползват от игра.'),
                h('div', { class: 'asset-grid' }, ...list.map((file) => tile(file, index))),
            ),
        ),
        h('p', { class: 'muted small mono' }, `public/${ASSET_PACKS_URL}${pack.id}/pack.json`),
    ];
}

/** Extras grouped by their folder (cards, buttons, hud, sheets…). */
function groupExtras(extras: AssetFile[]): [string, AssetFile[]][] {
    const titles: Record<string, string> = { extras: 'Оригинален дизайн', cards: 'Карти – оригинали от GPT', buttons: 'Бутони', hud: 'Табелки', sheets: 'Sprite sheets', '': 'Други файлове' };
    const groups = new Map<string, AssetFile[]>();
    for (const file of extras) {
        const parts = file.path.split('/');
        const folder = parts.length > 2 ? parts[parts.length - 2] : '';
        groups.set(folder, [...(groups.get(folder) ?? []), file]);
    }
    return [...groups.entries()].map(([folder, list]) => [titles[folder] ?? folder, list]);
}

// ---------------------------------------------------------------- tiles and the full-size viewer

function filesOf(pack: AssetPackManifest): AssetFile[] {
    const order = (role: string) => (ROLE_ORDER.includes(role) ? ROLE_ORDER.indexOf(role) : ROLE_ORDER.length + faceOrder(role));
    const roles = Object.keys(pack.urls)
        .sort((a, b) => order(a) - order(b))
        .map((role): AssetFile => ({ name: role, url: pack.urls[role], path: `${pack.id}/${pack.assets[role]}`, note: '', role: true, face: faceOfRole(role) !== null }));
    const extras = Object.entries(pack.extras).map(([name, extra]): AssetFile => ({ name, url: extra.url, path: `${pack.id}/${extra.file}`, note: extra.note ?? '', role: false, face: false }));
    return [...roles, ...extras];
}

function tile(file: AssetFile, index: AssetPackIndex): HTMLElement {
    const size = h('span', { class: 'asset-size' });
    const img = h('img', { src: file.url, alt: file.name, loading: 'lazy' });
    img.addEventListener('load', () => (size.textContent = `${img.naturalWidth} × ${img.naturalHeight}`));
    return h(
        'button',
        { class: 'asset-tile', type: 'button', onclick: () => openViewer(file, index) },
        h('span', { class: 'asset-picture checker' }, img),
        h('span', { class: 'asset-name mono' }, file.name),
        size,
    );
}

/** The pack's skin (the look all games take from it) and the colors of its theme. */
function skinInfo(pack: AssetPackManifest): HTMLElement[] {
    if (!pack.skin && !pack.theme) return [];
    const colors = Object.entries(pack.theme ?? {}).filter(([, value]) => /^#[0-9a-f]{6}$/i.test(value));
    return [
        h(
            'div',
            { class: 'skin-info' },
            pack.skin ? h('span', { class: 'chip' }, `скин: ${pack.skin}`) : null,
            pack.theme ? h('span', { class: 'muted small' }, 'тема на игрите:') : null,
            ...colors.map(([name, value]) => h('span', { class: 'swatch', title: `${name} ${value}`, style: `background: ${value}` })),
        ),
    ];
}

/**
 * The pack's decks: a tab per deck (all 52, 7 – A, 9 – A) and its cards, one block per suit.
 * Each card opens full size.
 */
function deckSection(pack: AssetPackManifest, faces: AssetFile[], index: AssetPackIndex): HTMLElement {
    const decks = index.decks.filter((deck) => deckFaces(pack, deck).length > 0);
    const byRole = new Map(faces.map((file) => [file.name, file]));
    const grid = h('div', { class: 'deck-suits' });
    const caption = h('p', { class: 'muted small deck-caption' });
    const tabs = decks.map((deck) => h('button', { class: 'chip', type: 'button', onclick: () => show(deck) }, `${deck.name} · ${deckFaces(pack, deck).length}`));

    function show(deck: AssetDeck): void {
        tabs.forEach((tab, i) => tab.classList.toggle('active', decks[i] === deck));
        const roles = deckFaces(pack, deck);
        const total = deck.ranks.length * 4;
        caption.textContent = `${deck.ranks[0]} – ${deck.ranks[deck.ranks.length - 1]}, ${total} карти · ${deck.games}${roles.length < total ? ` · в пакета има ${roles.length}` : ''}`;
        const suits = [0, 1, 2, 3].map((i) => roles.slice(i * deck.ranks.length, (i + 1) * deck.ranks.length));
        grid.replaceChildren(
            ...suits
                .filter((row) => row.length > 0)
                .map((row) =>
                    h(
                        'div',
                        { class: 'deck-grid', style: `--cols: ${row.length <= 8 ? row.length : 7}` },
                        ...row.map((role) => byRole.get(role)).filter((file): file is AssetFile => !!file).map((file) => deckCard(file, index)),
                    ),
                ),
        );
    }

    if (decks.length) show(decks[0]);
    return h('div', { class: 'deck-section' }, h('div', { class: 'chips' }, ...tabs), caption, grid);
}

function deckCard(file: AssetFile, index: AssetPackIndex): HTMLElement {
    return h(
        'button',
        { class: 'deck-card', type: 'button', title: file.name, onclick: () => openViewer(file, index) },
        h('img', { src: file.url, alt: file.name, loading: 'lazy' }),
    );
}

function openViewer(file: AssetFile, index: AssetPackIndex): void {
    const info = h('div', { class: 'viewer-info' });
    const img = h('img', { src: file.url, alt: file.name });
    const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const overlay: HTMLDivElement = h(
        'div',
        { class: 'viewer', onclick: (e: Event) => e.target === overlay && close() },
        h('button', { class: 'viewer-close', type: 'button', onclick: close, 'aria-label': 'Затвори' }, '✕'),
        h('div', { class: 'viewer-picture checker' }, img),
        info,
    );
    const describe = (bytes: number | null) => {
        const lines = [
            h('strong', { class: 'mono' }, file.name),
            file.role ? h('div', { class: 'muted' }, `роля · ${describeRole(index, file.name)}`) : file.note ? h('div', { class: 'muted' }, file.note) : null,
            h('div', { class: 'mono small' }, file.path),
            h('div', { class: 'mono small' }, [img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight} px` : '', bytes ? `${Math.round(bytes / 1024)} KB` : ''].filter(Boolean).join(' · ')),
            h('a', { class: 'button small', href: file.url, target: '_blank', rel: 'noopener' }, 'Отвори файла ↗'),
        ];
        info.replaceChildren(...lines.filter((l): l is HTMLElement => l !== null));
    };
    describe(null);
    img.addEventListener('load', () => void fileSize(file.url).then(describe));
    document.addEventListener('keydown', onKey);
    document.body.append(overlay);
}

async function fileSize(url: string): Promise<number | null> {
    try {
        const response = await fetch(url, { method: 'HEAD' });
        const length = Number(response.headers.get('content-length'));
        return length > 0 ? length : null;
    } catch {
        return null;
    }
}

/** A few of the pack's role pictures, small, with a link to all of them (used on the games page). */
export function packPreview(pack: AssetPackManifest, limit = 4): HTMLElement {
    const files = filesOf(pack);
    const shown = files.filter((f) => f.role && !f.face).slice(0, limit);
    return h(
        'div',
        { class: 'pack-preview' },
        ...shown.map((f) => h('figure', { class: `role-${f.name}` }, h('img', { src: f.url, alt: f.name, loading: 'lazy' }), h('figcaption', {}, f.name))),
        files.length > shown.length ? h('a', { class: 'chip link', href: `#/assets/${pack.id}` }, `всички ${files.length} →`) : null,
    );
}
