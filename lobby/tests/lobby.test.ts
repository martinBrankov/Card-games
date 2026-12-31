/**
 * Tests of the lobby's pure logic (shapes, packing, kinds, banner choice, the header's scenes). Run by `node lobby/check.mjs`,
 * which bundles this file with esbuild and calls every test in `TESTS`.
 */
import { GAMES } from '@app/core/game/catalog';
import configJson from '../data/lobby.json';
import { blurBackground, pickBanner, pictureUrl } from '../src/model/banners';
import { HEADER_TRANSITIONS, headerScenes, sceneForKind } from '../src/model/header';
import { currentCategories } from '../../shared/siteRules';
import { buildLobby, gameUrl, spotlightGames, withNewGames, type CatalogGame, type LobbyConfig } from '../src/model/lobby';
import { nameLines } from '../src/model/nameLines';
import { pack, type PackItem, type Packed } from '../src/model/packer';
import { candidates, parseShape, SHAPES, type Shape } from '../src/model/shapes';

const config = configJson as LobbyConfig;

function assert(ok: unknown, message: string): asserts ok {
    if (!ok) throw new Error(message);
}

function equal<T>(actual: T, expected: T, message: string): void {
    const a = JSON.stringify(actual);
    const e = JSON.stringify(expected);
    assert(a === e, `${message}: got ${a}, expected ${e}`);
}

/** Every item placed once, inside the grid, no two tiles on one cell. */
function checkPacking(items: readonly PackItem[], packed: Packed, label: string): void {
    equal(packed.tiles.map((t) => t.id).sort(), items.map((i) => i.id).sort(), `${label}: every banner once`);
    const seen = new Set<string>();
    for (const t of packed.tiles) {
        assert(t.w >= 1 && t.h >= 1 && t.x >= 0 && t.y >= 0 && t.x + t.w <= packed.columns && t.y + t.h <= packed.rows, `${label}: ${t.id} outside ${JSON.stringify(t)}`);
        for (let y = t.y; y < t.y + t.h; y++)
            for (let x = t.x; x < t.x + t.w; x++) {
                assert(!seen.has(`${x},${y}`), `${label}: ${t.id} overlaps at ${x},${y}`);
                seen.add(`${x},${y}`);
            }
    }
    equal(packed.columns * packed.rows - seen.size, packed.holes, `${label}: holes counted`);
}

/** A small seeded random (mulberry32), so failures repeat. */
function random(seed: number): () => number {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const at = (packed: Packed, id: string) => {
    const t = packed.tiles.find((tile) => tile.id === id)!;
    return [t.x, t.y, t.w, t.h];
};

export const TESTS: [string, () => void][] = [
    ['hidden entries stay out of rest, tabs and recommendations', () => {
        const catalog = ['a','b','c','d'].map(id => ({ id, name: id, tagline: '' }));
        const cfg = { ...config, categories: [
            { id: 'one', name: '', color: '', hidden: true, games: [{ id: 'a' }] },
            { id: 'rest', name: '', color: '', rest: true, hidden: false, games: [{ id: 'b', hidden: true }, { id: 'c' }] },
        ] };
        const kinds = buildLobby(catalog, cfg);
        equal(kinds.map(c => c.games.map(g => g.id)), [['c','d']], 'visible games');
        equal(spotlightGames(kinds, { games: ['a','b'] }, 'all').map(g => g.id), ['c','d'], 'safe fallback');
        cfg.categories[1].hidden = true;
        equal(buildLobby(catalog, cfg), [], 'all paused');
    }],
    [
        'shapes: names and cells',
        () => {
            equal(parseShape('hero'), { w: 4, h: 2 }, 'hero');
            equal(parseShape('3x2'), { w: 3, h: 2 }, '3x2');
            equal(parseShape('2 × 5'), { w: 2, h: 5 }, '2 × 5');
            equal(parseShape('0x2'), null, '0x2');
            equal(parseShape('huge'), null, 'unknown name');
            equal(parseShape(undefined), null, 'none');
        },
    ],
    [
        'shapes: candidates shrink inside the shape and end with one cell',
        () => {
            for (const shape of Object.values(SHAPES) as Shape[]) {
                const list = candidates(shape);
                equal(list[0], shape, 'first is the shape');
                assert(list.every((s) => s.w <= shape.w && s.h <= shape.h), 'inside');
                equal(list[list.length - 1], { w: 1, h: 1 }, 'last is one cell');
            }
            equal(candidates(SHAPES.tall)[1], { w: 2, h: 2 }, 'tall → square next');
        },
    ],
    [
        'pack: the phone layout of „Карти“ is the designed one',
        () => {
            const cards = { games: ['belot', 'santase', 'bridge', '358'].map((id, i) => ({
                id, shape: [SHAPES.hero, SHAPES.tall, SHAPES.square, SHAPES.wide][i],
            })) };
            const packed = pack(cards.games, { columns: 4 });
            equal(at(packed, 'belot'), [0, 0, 4, 2], 'belot hero');
            equal(at(packed, 'santase'), [0, 2, 2, 3], 'santase tall');
            equal(at(packed, 'bridge'), [2, 2, 2, 2], 'bridge square');
            equal(at(packed, '358'), [2, 4, 2, 1], '358 wide');
            equal(packed.holes, 0, 'no holes');
        },
    ],
    [
        'pack: every kind of lobby.json on 4, 6 and 8 columns has no holes',
        () => {
            for (const kind of buildLobby(GAMES, config))
                for (const columns of [4, 6, 8]) {
                    const items = kind.games.map((g) => ({ id: g.id, shape: g.shape }));
                    const packed = pack(items, { columns });
                    checkPacking(items, packed, `${kind.id} / ${columns}`);
                    equal(packed.holes, 0, `${kind.id} / ${columns} holes`);
                }
        },
    ],
    [
        'pack: shapes wider than the grid are clamped',
        () => {
            const packed = pack([{ id: 'a', shape: SHAPES.hero }], { columns: 2 });
            equal(at(packed, 'a'), [0, 0, 2, 2], 'hero on 2 columns');
        },
    ],
    [
        'pack: a banner that does not fit lets the next one go first',
        () => {
            const packed = pack(
                [
                    { id: 'a', shape: SHAPES.landscape },
                    { id: 'b', shape: SHAPES.square },
                    { id: 'c', shape: SHAPES.slim },
                ],
                { columns: 4 },
            );
            equal(at(packed, 'c'), [3, 0, 1, 2], 'slim fills the column beside the landscape');
            equal(at(packed, 'b'), [0, 2, 4, 2], 'square goes under it and grows over the gap');
        },
    ],
    [
        'pack: the gap at the end is closed by growing a banner',
        () => {
            const items = [
                { id: 'a', shape: SHAPES.hero },
                { id: 'b', shape: SHAPES.wide },
            ];
            const packed = pack(items, { columns: 4 });
            equal(packed.holes, 0, 'no holes');
            equal(at(packed, 'b'), [0, 2, 4, 1], 'wide grows to the whole row');
            equal(pack(items, { columns: 4, fill: false }).holes, 2, 'without filling: 2 free cells');
        },
    ],
    [
        'pack: a short last row is shared – two tall banners on 8 columns are half the width each',
        () => {
            const packed = pack(
                [
                    { id: 'a', shape: SHAPES.tall },
                    { id: 'b', shape: SHAPES.tall },
                ],
                { columns: 8 },
            );
            equal([at(packed, 'a'), at(packed, 'b')], [[0, 0, 4, 3], [4, 0, 4, 3]], 'both widened');
            const stacked = pack(
                [
                    { id: 'a', shape: SHAPES.hero },
                    { id: 'b', shape: SHAPES.tall },
                    { id: 'c', shape: SHAPES.square },
                    { id: 'd', shape: SHAPES.wide },
                ],
                { columns: 6 },
            );
            equal(stacked.holes, 0, 'stacked band: no holes');
        },
    ],
    [
        'pack: 2000 random lists – valid, order kept within the lookahead, few holes',
        () => {
            const rnd = random(7);
            const names = Object.keys(SHAPES) as (keyof typeof SHAPES)[];
            let holes = 0;
            let cells = 0;
            for (let run = 0; run < 2000; run++) {
                const columns = 1 + Math.floor(rnd() * 8);
                const items = Array.from({ length: 1 + Math.floor(rnd() * 14) }, (_, i) => ({ id: `g${i}`, shape: { ...SHAPES[names[Math.floor(rnd() * names.length)]] } }));
                const packed = pack(items, { columns });
                checkPacking(items, packed, `run ${run} (${columns} columns)`);
                // tiles are in the order they were placed: at most 2 (lookahead) places early, a few late
                packed.tiles.forEach((t, placed) => {
                    const turn = Number(t.id.slice(1));
                    assert(placed >= turn - 2 && placed <= turn + 4, `run ${run}: ${t.id} placed ${placed}th`);
                });
                holes += packed.holes;
                cells += packed.columns * packed.rows;
            }
            assert(holes / cells < 0.01, `holes ${holes} of ${cells} cells`);
        },
    ],
    [
        'pack: the same input gives the same tiles',
        () => {
            const items = buildLobby(GAMES, config).flatMap((k) => k.games);
            equal(pack(items, { columns: 6 }), pack(items, { columns: 6 }), 'deterministic');
        },
    ],
    [
        'lobby: every game of the catalog once; unknown ids skipped; new games go to the rest kind; section backgrounds',
        () => {
            const catalog: CatalogGame[] = [
                { id: 'belot', name: 'Белот', tagline: 't' },
                { id: 'chess', name: 'Шах', tagline: 't' },
                { id: 'newgame', name: 'Нова', tagline: 't' },
            ];
            const cfg: LobbyConfig = {
                title: 'Игри',
                allLabel: 'Всички',
                play: 'Играй',
                defaultShape: 'wide',
                categories: [
                    { id: 'cards', name: 'Карти', color: '#111', games: [{ id: 'belot', shape: 'hero', badge: 'Хит' }, { id: 'gone' }] },
                    { id: 'more', name: 'Други', color: '#222', rest: true, games: [] },
                    { id: 'board', name: 'Настолни', color: '#333', games: [{ id: 'chess', shape: 'nonsense', mark: '♚', focus: '30% 50%' }, { id: 'belot' }] },
                    { id: 'empty', name: 'Празно', color: '#444', games: [{ id: 'gone' }] },
                ],
            };
            const kinds = buildLobby(catalog, cfg, { belot: { wide: 'b.webp' }, board: { panorama: 'k.webp' }, 'section-cards': { panorama: 's.webp', wide: 'x.webp' } });
            equal(kinds.map((k) => k.id), ['cards', 'more', 'board'], 'empty kinds left out');
            equal(kinds.map((k) => k.games.map((g) => g.id)), [['belot'], ['newgame'], ['chess']], 'games per kind');
            equal(kinds[1].games[0].shape, { w: 2, h: 1 }, 'new game: default shape');
            equal(kinds[2].games[0].shape, { w: 2, h: 1 }, 'bad shape → default');
            equal(kinds[2].games[0].mark, '♚', 'mark');
            equal([kinds[2].games[0].focus, kinds[0].games[0].focus], ['30% 50%', null], 'focus');
            equal(kinds[0].games[0].banners, { wide: 'b.webp' }, 'banners');
            equal(kinds[0].games[0].color, '#111', 'colour of the kind');
            equal([kinds[0].games[0].badge, kinds[2].games[0].badge], ['Хит', null], 'badge');
            equal([kinds[0].games[0].kind, kinds[1].games[0].kind], ['Карти', 'Други'], 'kind name');
            equal(kinds.map((k) => k.background), ['s.webp', null, null], 'section background: only section-<kind>-panorama');
        },
    ],
    [
        'lobby: the real lobby.json lists every game of the catalog',
        () => {
            const shown = buildLobby(GAMES, { ...config, categories: config.categories.map(c => ({ ...c, hidden: false, games: c.games.map(g => ({ ...g, hidden: false })) })) }).flatMap((k) => k.games.map((g) => g.id));
            equal([...shown].sort(), GAMES.map((g) => g.id).sort(), 'all games shown once');
            const listed = new Set(config.categories.flatMap((c) => c.games.map((g) => g.id)));
            const unlisted = GAMES.filter((g) => !listed.has(g.id)).map((g) => g.id);
            if (unlisted.length) console.log(`  note: not in lobby/data/lobby.json yet (shown under the rest kind): ${unlisted.join(', ')}`);
            for (const c of config.categories) for (const g of c.games) assert(parseShape(g.shape ?? config.defaultShape), `${g.id}: shape "${g.shape}"`);
        },
    ],
    [
        'lobby: move old default placements once, preserving visibility, custom banners and later overrides',
        () => {
            const saved = structuredClone(config);
            delete saved.categoryRevision;
            const games = (data: LobbyConfig, id: string) => data.categories.find(c => c.id === id)!.games;
            const snooker = games(saved, 'physics').find(g => g.id === 'snooker')!;
            games(saved, 'physics').splice(games(saved, 'physics').indexOf(snooker), 1);
            games(saved, 'more').push({ ...snooker, hidden: true, shape: 'tower' });
            const updated = withNewGames(saved, config);
            equal(games(updated, 'physics').filter(g => g.id === 'snooker'), [{ ...snooker, hidden: true, shape: 'tower' }], 'saved banner');
            equal(updated.categoryRevision, config.categoryRevision, 'every step made');
            const more = games(updated, 'more');
            assert(!more.some(g => g.id === 'snooker'), 'no duplicate');
            more.push(games(updated, 'physics').pop()!);
            equal(withNewGames(updated, config), updated, 'operator can move it back');
        },
    ],
    [
        'lobby: a lobby saved before „Пасианси“ gets the kind after „Карти“ with its games and scene, and the later moves',
        () => {
            const list = (...ids: string[]) => ids.map((id) => ({ id, shape: 'tall' }));
            const kind = (id: string, ...ids: string[]) => ({ id, name: id, color: '', games: list(...ids) });
            const saved: LobbyConfig = {
                ...config, categoryRevision: 1, header: { intervalMs: 9, scenes: [{ id: 'cards' }, { id: 'kids' }] },
                categories: [kind('cards', 'belot', 'klondike', 'spider', 'freecell', 'pyramid'), kind('puzzles', 'sudoku', 'slide-merge'), kind('physics', 'merge', 'darts'),
                    kind('adventures', 'super-rabbit'), kind('build', 'crane', 'rails', 'laurel-pass'), kind('more', 'snake')],
            };
            const before = structuredClone(saved);
            const updated = currentCategories(saved);
            equal(updated.categories.map((c) => [c.id, ...c.games.map((g) => g.id)]), [['cards', 'belot'],
                ['solitaire', 'freecell', 'pyramid', 'spider', 'klondike'], ['puzzles', 'sudoku', 'rails'], ['physics', 'darts'], ['adventures'],
                ['build', 'crane'], ['more', 'snake', 'super-rabbit', 'laurel-pass', 'slide-merge', 'merge']], 'kinds');
            equal(updated.categories[1].games[0], { id: 'freecell', shape: 'tall' }, 'its saved banner');
            equal(updated.header, { intervalMs: 9, scenes: [{ id: 'cards' }, { id: 'solitaire', fallback: 'section-solitaire' }, { id: 'kids' }] }, 'scene');
            equal(saved, before, 'the saved lobby is not changed');
            const own = config.categories.find((c) => c.id === 'solitaire')!;
            equal([updated.categories[1].name, updated.categories[1].color], [own.name, own.color], 'the same name and colour as lobby.json');
        },
    ],
    [
        'lobby: a new game goes to its own kind in a saved lobby that does not know it',
        () => {
            const kind = (id: string, games: LobbyConfig['categories'][number]['games'], rest = false) => ({ id, name: id, color: '', rest, games });
            const first = { ...config, categories: [kind('cards', [{ id: 'belot' }, { id: 'war', shape: 'wide' }]), kind('gone', [{ id: 'chess' }]), kind('more', [], true)] };
            const saved = { ...config, categories: [kind('cards', []), kind('more', [{ id: 'belot', hidden: true }], true)] };
            const merged = withNewGames(saved, first);
            equal(merged.categories, [kind('cards', [{ id: 'war', shape: 'wide' }]), kind('more', [{ id: 'belot', hidden: true }], true)], 'new game added, moved and hidden ones kept');
            equal(saved.categories[0].games, [], 'the saved lobby is not changed');
        },
    ],
    [
        'spotlight: the configured games of the tab, else the first games of the tab',
        () => {
            const kinds = buildLobby(GAMES, { ...config, categories: [
                { id: 'cards', name: 'Карти', color: '', games: ['belot','santase','bridge','358','war'].map(id => ({ id })) },
                { id: 'more', name: 'Други', color: '', games: [{ id: 'laurel-pass' }, { id: 'associations' }] },
                { id: 'rest', name: '', color: '', games: [] },
            ] });
            const ids = (tab: string, games: string[]) => spotlightGames(kinds, { games }, tab).map((g) => g.id);
            equal(ids('all', ['chess', 'belot', 'nope']), ['chess', 'belot'], 'all: configured order, unknown skipped');
            equal(ids('cards', ['chess', 'belot', 'war']), ['belot', 'war'], 'a kind: only its own');
            equal(ids('cards', ['chess', 'belot']), ['belot', 'santase', 'bridge', '358'], 'fewer than 2 → the first 4 of the kind');
            equal(ids('more', []), ['laurel-pass', 'associations'], 'a small kind: all of it');
            equal(spotlightGames(kinds, undefined, 'nope'), [], 'unknown tab: none');
            equal(spotlightGames(kinds, { manual: true, games: ['war'] }, 'all').map(g => g.id), ['war'], 'manual selection');
            assert(config.spotlight!.games.every(id => GAMES.some(g => g.id === id)), 'lobby.json spotlight ids are games');
        },
    ],
    [
        'banners: the closest picture to the tile',
        () => {
            const all = { wide: 'w', tall: 't', square: 's' };
            equal(pickBanner(all, 2)?.kind, 'wide', '2:1 → wide');
            equal(pickBanner(all, 0.5)?.kind, 'tall', '1:2 → tall');
            equal(pickBanner(all, 1.05)?.kind, 'square', 'square');
            equal(pickBanner({ wide: 'w' }, 0.5)?.url, 'w', 'only wide → wide everywhere');
            equal(pickBanner({ wide: 'w', tall: 't' }, 1)?.kind, 'wide', 'square tile, no square picture → wide (tie goes to the first)');
            equal(pickBanner({}, 1), null, 'none');
            const five = { wide: 'w', tall: 't', square: 's', panorama: 'p', tower: 'T' };
            const tile = (cols: number, rows: number) => (cols * 83 + (cols - 1) * 10) / (rows * 83 + (rows - 1) * 10); // phone cells
            equal(
                [tile(4, 2), tile(3, 2), tile(2, 1), tile(2, 2), tile(2, 3), tile(2, 4), tile(1, 2)].map((a) => pickBanner(five, a)?.kind),
                ['panorama', 'wide', 'panorama', 'square', 'tall', 'tower', 'tower'],
                'all five: hero, landscape, wide, square, tall, tower, slim',
            );
            equal([pickBanner(five, 16 / 10)?.kind, pickBanner(five, 21 / 8)?.kind], ['wide', 'panorama'], 'spotlight: phone, desktop');
            equal(pickBanner(undefined, 1), null, 'no set');
        },
    ],
    [
        'banners: the blurred preview',
        () => {
            equal(blurBackground('AA=='), 'url("data:image/webp;base64,AA==") center / cover no-repeat', 'middle');
            equal(blurBackground('AA==', '50% 20%').includes('50% 20% / cover'), true, 'cropped like the picture');
            equal(blurBackground(undefined), '', 'none');
        },
    ],
    [
        'a name on two lines: the upper one is the shorter',
        () => {
            equal(nameLines('Мостове между острови').join('/'), 'Мостове/между острови', 'cut');
            equal(nameLines('Блоков пъзел 10 × 10').join('/'), 'Блоков/пъзел 10 × 10', 'cut');
            equal(nameLines('Не се сърди човече').join('/'), 'Не се/сърди човече', 'cut');
            equal(nameLines('Праисторическата долина').join('/'), 'Праисторическата/долина', 'no better cut');
            equal(nameLines('Белот').join('/'), 'Белот', 'cut');
        },
    ],
    [
        'banners: the small copy when it is sharp enough, else the full picture',
        () => {
            const set = { square: 'S', panorama: 'P', logo: 'L', small: { square: 's', panorama: 'p', logo: 'l' } };
            equal(pictureUrl(set, 'square', 175, 175, 3), 's', 'phone square tile (density counted as 2): 350 px of 512');
            equal(pictureUrl(set, 'panorama', 362, 175, 2), 'p', 'phone hero tile');
            equal(pictureUrl(set, 'panorama', 1236, 460, 1), 'P', 'desktop spotlight: full');
            equal(pictureUrl(set, 'square', 300, 300, 2), 'S', 'desktop square tile at 2×: full');
            equal(pictureUrl(set, 'logo', 260, 120, 2, 'contain'), 'l', 'logo fits inside');
            equal(pictureUrl({ square: 'S' }, 'square', 10, 10), 'S', 'no small copy → full');
            equal(pictureUrl({ small: { square: 's' } }, 'square', 10, 10), null, 'no full picture → none');
        },
    ],
    [
        'header: own pictures, else the fallback panorama; scenes without either left out; transitions in turn',
        () => {
            const banners = {
                'header-hall': { panorama: 'H', front: 'HF', small: { panorama: 'h', front: 'hf' } },
                'section-cards': { panorama: 'C', small: { panorama: 'c' } },
                'section-more': { panorama: 'M' },
                belot: { wide: 'B' },
            };
            const scenes = headerScenes(
                {
                    scenes: [
                        { id: 'hall', fallback: 'section-cards' },
                        { id: 'cards', fallback: 'section-cards', focus: '50% 30%' },
                        { id: 'nothing' },
                        { id: 'wide-only', fallback: 'belot' },
                        { id: 'quest', kind: 'more', fallback: 'section-more', transition: 'zoom' },
                    ],
                },
                banners,
            );
            equal(scenes.map((s) => s.id), ['hall', 'cards', 'quest'], 'scenes with a panorama');
            equal(scenes[0].pictures, banners['header-hall'], 'own pictures win over the fallback');
            equal([scenes[0].own, scenes[1].own], [true, false], 'own / borrowed');
            equal(scenes[1].pictures, { panorama: 'C', small: { panorama: 'c' } }, 'only the fallback panorama (and its small copy)');
            equal(scenes[1].focus, '50% 30%', 'focus');
            equal(scenes.map((s) => s.transition), ['iris', 'blinds', 'zoom'], 'transitions in turn, or the chosen one');
            equal(scenes.map((s) => s.kind), ['hall', 'cards', 'more'], 'kind: its own or the id');
            equal(['cards', 'more', 'casino', null].map((k) => sceneForKind(scenes, k)), [1, 2, 0, 0], 'scene of a kind; the first one for a kind without a scene');
            equal(sceneForKind([], 'cards'), 0, 'no scenes');
            equal(headerScenes(undefined, banners), [], 'no header: no scenes');
            const real = headerScenes(config.header, {});
            equal(real, [], 'the real lobby.json without pictures: none');
            assert((config.header?.scenes ?? []).length >= 4, 'the real lobby.json lists the scenes');
            const kinds = new Set((config.header?.scenes ?? []).map((s) => s.kind ?? s.id));
            const missing = config.categories.filter((c) => !kinds.has(c.id)).map((c) => c.id);
            equal(missing, [], 'the real lobby.json: every kind of games has its scene');
            assert((config.header?.scenes ?? []).every((s) => !s.transition || HEADER_TRANSITIONS.includes(s.transition)), 'known transitions');
        },
    ],
    [
        'links: the game page next to the lobby, with the version',
        () => {
            equal(gameUrl('belot'), '../play.html?game=belot&from=lobby', 'plain');
            equal(gameUrl('358', 'abc1234'), '../play.html?game=358&from=lobby&v=abc1234', 'with v');
        },
    ],
];
