import { Button, DEFAULT_THEME, SignalBus, cardCode, pixiAssets } from '@app/elements';
import { deckCards, type Buildable } from '@app/components';
import { ASSOCIATION_CARDS, GoldSkin, associationCardRole, cardFaceRole, faceRole, packAsset } from '@app/game';
import { Injector } from '@app/core/di/Injector';
import { APP_BUS, ASSETS, KEYBOARD, MODALS, NETWORK, OVERLAY, SCREEN, SOUND, STAGE, THEME, TOASTS } from '@app/core/di/tokens';
import { Stage } from '@app/core/Stage';
import { Sound } from '@app/core/Sound';
import { NetworkClient } from '@app/core/net/NetworkClient';
import { KeyboardService, ModalService, ToastService } from '@app/core/services';
import { ContainerGameHost } from '@app/core/game/ContainerGameHost';
import { DesignStore } from './model/DesignStore';
import { getToken } from './model/github';
import { LIBRARY, PAGES, pageOfId, type GoldKit } from './library';
import { GOLD_BOARD_SAMPLE_ROLES, MAHJONG_SAMPLE_FACES, RUNE_SAMPLE_ROLES } from './library/components';
import { install as installClock } from './canvas/clock';
import { installAutomation } from './automation';
import { Workspace, type Mode } from './canvas/Workspace';
import type { Frame } from './canvas/Frame';
import { pathOf, type Part } from './canvas/parts';
import { Inspector } from './panels/Inspector';
import { Layers } from './panels/Layers';
import { Comments, author } from './panels/Comments';
import { openSettings } from './panels/Settings';
import { h, toast } from './panels/dom';

/**
 * The design tool: the app's elements, components and games on one canvas (like Figma).
 * Move and edit them, pin comments; „Запази“ commits design/data/design.json to the repo,
 * and an agent carries the changes into app/src.
 */

type Tab = 'props' | 'layers' | 'comments';

const SHEET_KEY = 'design.sheet';
const PAGE_KEY = 'design.page';

async function main(): Promise<void> {
    installClock(); // before any game code: ⏸ freezes its timers
    // ---------------------------------------------------------------- DOM shell
    const modeButtons: Record<Mode, HTMLButtonElement> = {
        select: h('button', { title: 'Избор: докосни част (влаченето само мести платното)' }, '➤'),
        move: h('button', { title: 'Местене: влачи избраната част или рамка за името ѝ' }, '✥'),
        play: h('button', { title: 'Игра: частите реагират' }, '▶'),
        comment: h('button', { title: 'Нов коментар: докосни място' }, '💬'),
    };
    const pageSelect = h('select', { class: 'jump', 'aria-label': 'Страница' });
    const saveButton = h('button', { class: 'save' }, 'Запази');
    const settingsButton = h('button', { title: 'Настройки' }, '⚙');
    const status = h('div', { class: 'status' }, 'Зареждам…');
    const stageHost = h('div', { class: 'stage' });
    const tabs: Record<Tab, HTMLButtonElement> = {
        props: h('button', {}, 'Свойства'),
        layers: h('button', {}, 'Слоеве'),
        comments: h('button', {}, 'Коментари'),
    };
    const sheetToggle = h('button', { class: 'sheet-toggle', title: 'Скрий / покажи панела' }, '▾');
    const sheetBody = h('div', { class: 'sheet-body' });
    const sheet = h('div', { class: 'sheet' }, h('div', { class: 'sheet-tabs' }, tabs.props, tabs.layers, tabs.comments, sheetToggle), sheetBody);
    const zoomIn = h('button', {}, '+');
    const zoomOut = h('button', {}, '−');
    const fitAll = h('button', { title: 'Всичко' }, '⤢');
    const pauseButton = h('button', { class: 'pause', title: 'Пауза: замразява играта; промяна или коментар тогава става отделна сцена' }, '⏸');
    const undoButton = h('button', { title: 'Отмени (ctrl+z)', disabled: true }, '↶');
    const redoButton = h('button', { title: 'Върни отмененото (ctrl+shift+z)', disabled: true }, '↷');
    const app = document.getElementById('app')!;
    app.append(
        h('header', { class: 'bar' }, h('span', { class: 'logo' }, '◆'), pageSelect, h('div', { class: 'modes' }, modeButtons.select, modeButtons.move, modeButtons.play, modeButtons.comment), saveButton, settingsButton),
        h('main', { class: 'workarea' }, stageHost, sheet),
    );

    stageHost.append(h('div', { class: 'zoom' }, zoomIn, zoomOut, fitAll, h('span', { class: 'gap' }), pauseButton, undoButton, redoButton), status);

    // ---------------------------------------------------------------- app services (same as the app's core)
    const stage = await Stage.create(stageHost, { background: '#1e2228' });
    const injector = new Injector();
    const sound = new Sound();
    sound.muted = true;
    injector
        .value(THEME, DEFAULT_THEME)
        .value(ASSETS, pixiAssets)
        .value(STAGE, stage)
        .value(OVERLAY, stage.overlay)
        .value(SCREEN, stage.app.stage)
        .value(APP_BUS, new SignalBus())
        .value(SOUND, sound)
        .singleton(NETWORK, () => new NetworkClient({ mock: true }))
        .singleton(KEYBOARD, (inj) => new KeyboardService(inj, stage))
        .singleton(TOASTS, (inj) => new ToastService(inj, stage))
        .singleton(MODALS, (inj) => new ModalService(inj, stage));
    injector.get(KEYBOARD);
    injector.onCreate((el) => {
        if (el instanceof Button) el.output.on('press').subscribe(() => sound.play('click'));
    });

    const store = new DesignStore();
    const [gold] = await Promise.all([loadGold(injector).catch((error) => (console.warn('gold pack', error), null)), store.load()]);
    const workspace = new Workspace(stage, injector, store, LIBRARY, () => gold);

    // ---------------------------------------------------------------- panels
    let tab: Tab = 'props';
    let collapsed = readSheet();
    const bottomInset = () => (window.innerWidth >= 900 || collapsed ? 0 : sheet.getBoundingClientRect().height);
    /** Open a page (build its frames), remember it and put it in the URL. */
    const openPage = async (id: string) => {
        pageSelect.value = id;
        writePage(id);
        const url = new URL(location.href);
        url.searchParams.set('page', id);
        url.searchParams.delete('frame');
        history.replaceState(null, '', url);
        status.classList.remove('error');
        await workspace.showPage(id, (done, total) => (status.textContent = `Зареждам ${done} / ${total}…`), bottomInset());
        if (workspace.page !== id) return;
        const failed = workspace.pageFrames.filter((f) => f.state === 'error');
        status.textContent = failed.length ? `Грешка в: ${failed.map((f) => f.entry.name).join(', ')}` : '';
        status.classList.toggle('error', failed.length > 0);
        renderPanels();
    };
    /** Go to a frame: switch to its page first. */
    const goTo = async (id: string) => {
        const page = pageOfId(id);
        if (!page) return;
        if (page !== workspace.page) await openPage(page);
        const frame = workspace.frame(id);
        if (!frame) return;
        workspace.select(frame, null);
        workspace.focusFrame(frame, bottomInset());
    };
    const inspector = new Inspector(store, workspace, { addComment: (frame, part) => newComment(frame, part), focus: (frame) => workspace.focusFrame(frame, bottomInset()) });
    const layers = new Layers(store, workspace, (id) => void goTo(id));
    const comments = new Comments(store, workspace, (c) => {
        const page = pageOfId(c.frame);
        const focus = () => workspace.focusComment(c, bottomInset());
        if (page && page !== workspace.page) void openPage(page).then(focus);
        else focus();
    });

    const showTab = (next: Tab) => {
        tab = next;
        for (const [key, button] of Object.entries(tabs)) button.classList.toggle('on', key === tab);
        if (tab !== 'comments') comments.open(null);
        sheetBody.replaceChildren(tab === 'props' ? inspector.el : tab === 'layers' ? layers.el : comments.el);
        renderPanels();
        setCollapsed(false);
    };
    const renderPanels = () => {
        if (tab === 'props') inspector.render(workspace.selected);
        else if (tab === 'layers') layers.render(workspace.selected);
        else comments.render();
    };
    const setCollapsed = (value: boolean) => {
        collapsed = value;
        sheet.classList.toggle('collapsed', value);
        sheetToggle.textContent = value ? '▴' : '▾';
        writeSheet(value);
    };
    for (const [key, button] of Object.entries(tabs)) button.addEventListener('click', () => showTab(key as Tab));
    sheetToggle.addEventListener('click', () => setCollapsed(!collapsed));

    /** A comment on a part (or the frame) at the middle of it. */
    function newComment(frame: Frame, part: Part | null, at?: { x: number; y: number }): void {
        let x = at?.x;
        let y = at?.y;
        if (x === undefined || y === undefined) {
            const b = part ? part.getBounds() : null;
            const local = b ? frame.view.toLocal({ x: b.x + b.width / 2, y: b.y + b.height / 2 }) : { x: frame.width / 2, y: 0 };
            x = local.x;
            y = local.y;
        }
        const key = workspace.editTarget(frame, null);
        const comment = store.addComment({ frame: key, target: part ? pathOf(part, frame.root) : '', targetLabel: part ? String(part.label) : '', x, y, anchor: workspace.anchorFor(frame, part, x, y), text: '', author: author() });
        showTab('comments');
        comments.open(comment.id);
        workspace.setMode('select');
    }

    // ---------------------------------------------------------------- wiring
    for (const [mode, button] of Object.entries(modeButtons)) button.addEventListener('click', () => workspace.setMode(mode as Mode));
    workspace.mode$.subscribe((mode) => {
        for (const [key, button] of Object.entries(modeButtons)) button.classList.toggle('on', key === mode);
        stageHost.dataset.mode = mode;
        if (mode === 'comment') toast('Докосни мястото на платното, за което е коментарът.');
        if (mode === 'move') toast(workspace.selected?.part ? 'Влачи избраната част. Рамка се мести за името ѝ.' : 'Първо избери част (или влачи рамка за името ѝ).');
    });
    workspace.selection$.subscribe(() => {
        if (tab === 'comments') return;
        renderPanels();
    });
    workspace.commentSpot$.subscribe(({ frame, part, x, y }) => newComment(frame, part, { x, y }));
    workspace.pinTap$.subscribe((c) => {
        showTab('comments');
        comments.open(c.id);
    });
    workspace.partMoved$.subscribe(() => tab === 'props' && renderPanels());
    store.changes$.subscribe((change) => {
        if (change.kind === 'all') workspace.placeFrames();
        if (tab !== 'comments' || change.kind === 'comments' || change.kind === 'all') renderPanels();
    });
    store.dirty$.subscribe((dirty) => {
        saveButton.classList.toggle('dirty', dirty);
        saveButton.textContent = dirty ? 'Запази •' : '✓';
        saveButton.title = dirty ? 'Запиши промените в репото' : 'Всичко е записано';
    });
    store.save$.subscribe((state) => {
        if (state.kind === 'saving') saveButton.textContent = 'Записвам…';
    });
    saveButton.addEventListener('click', () => void save());
    settingsButton.addEventListener('click', () => openSettings(store));
    zoomIn.addEventListener('click', () => workspace.zoomBy(1.25));
    zoomOut.addEventListener('click', () => workspace.zoomBy(0.8));
    fitAll.addEventListener('click', () => workspace.focusAll(bottomInset()));

    // pause, undo / redo
    pauseButton.addEventListener('click', () => workspace.setPaused(!workspace.paused));
    workspace.paused$.subscribe((paused) => {
        pauseButton.textContent = paused ? '⏵' : '⏸';
        pauseButton.classList.toggle('on', paused);
        stageHost.classList.toggle('paused', paused);
        if (paused) toast('Пауза. Промяна или коментар по играта сега става отделна сцена.');
    });
    const undo = () => store.undo() || toast('Няма какво да се отмени.');
    const redo = () => store.redo() || toast('Няма какво да се върне.');
    undoButton.addEventListener('click', undo);
    redoButton.addEventListener('click', redo);
    store.history$.subscribe(({ undo: canUndo, redo: canRedo }) => {
        undoButton.disabled = !canUndo;
        redoButton.disabled = !canRedo;
    });
    document.addEventListener('keydown', (e) => {
        if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
        const target = e.target as HTMLElement;
        if (target.closest('input, textarea')) return;
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
    });

    async function save(): Promise<void> {
        if (!store.isDirty) return toast('Няма незаписани промени.');
        if (!getToken()) return openSettings(store, 'За да записваш в репото, сложи GitHub токен.');
        try {
            await store.save(store.summary());
            toast('Записано в репото ✓');
        } catch (error) {
            // a toast is too easy to miss: say it until it is closed
            alert(`Не успях да запиша в репото:\n${(error as Error).message}`);
        }
    }

    // pages: elements, components, one per game
    for (const page of PAGES) pageSelect.append(h('option', { value: page.id }, page.name));
    pageSelect.addEventListener('change', () => void openPage(pageSelect.value));

    setCollapsed(collapsed);
    showTab('props');
    if (collapsed) setCollapsed(true);
    workspace.setMode('select');
    Object.assign(globalThis, { workspace, store, stage, __PIXI_APP__: stage.app });
    installAutomation(workspace, goTo);

    // ---------------------------------------------------------------- first page
    const params = new URLSearchParams(location.search);
    const target = params.get('frame');
    if (target && pageOfId(target)) await goTo(target);
    else await openPage(params.get('page') ?? readPage() ?? PAGES[0].id);

    // ---------------------------------------------------------------- GitHub connection
    if (getToken() && store.loadError) alert(`GitHub токенът не работи:\n${store.loadError}\n\nПровери го в ⚙.`);
    let saveNow = false;
    try {
        saveNow = sessionStorage.getItem('design.saveAfterReload') === '1';
        sessionStorage.removeItem('design.saveAfterReload');
    } catch {
        /* no session storage */
    }
    if (getToken() && !store.loadError) {
        if (saveNow && !store.isDirty) toast('Свързан с GitHub ✓');
        else if (store.isDirty && (saveNow || confirm('Има незаписани промени от предишния път. Да ги запиша ли в репото сега?'))) await save();
    }
}

/** Load the gold pack once: its pictures, card faces and theme, for the gold-skin samples. */
const CHESS_PIECES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

async function loadGold(injector: Injector): Promise<GoldKit> {
    const host = new ContainerGameHost(injector);
    const deck = deckCards('full');
    await host.loadPack({ pack: 'gold', roles: [...GoldSkin.roles], optional: ['cardBack', ...deck.map(cardFaceRole), ...GOLD_BOARD_SAMPLE_ROLES] });
    // the chess pack's board and pieces, for the chess components' samples (aliases chess/<role>)
    await new ContainerGameHost(injector).loadPack({ pack: 'chess', roles: [], optional: ['chessBoard', 'title', ...CHESS_PIECES.map((p) => `piece${p[0].toUpperCase()}${p[1]}`)] }).catch((e) => console.warn('chess pack', e));
    await new ContainerGameHost(injector).loadPack({ pack: 'mahjong', roles: [], optional: ['tile', ...MAHJONG_SAMPLE_FACES.map(faceRole)] }).catch((e) => console.warn('mahjong pack', e));
    // „Съзвучия“ illustrations for the AssociationGrid samples (no theme change: a fresh host scope)
    await new ContainerGameHost(injector).loadPack({ pack: 'associations', roles: [], optional: ASSOCIATION_CARDS.map(associationCardRole) }).catch((e) => console.warn('associations pack', e));
    // „Руни“ faces and back for the PictureCard / PictureHand / PicturePile samples (aliases runes/<role>)
    await new ContainerGameHost(injector).loadPack({ pack: 'runes', roles: [], optional: ['cardBack', ...RUNE_SAMPLE_ROLES] }).catch((e) => console.warn('runes pack', e));
    await new ContainerGameHost(injector).loadPack({ pack: 'battleship', roles: [], optional: ['ocean', 'boardFrame', 'hit', 'miss', 'target', 'ship2', 'ship3', 'ship4', 'ship5'] }).catch((e) => console.warn('battleship pack', e));
    await new ContainerGameHost(injector).loadPack({ pack: 'tabla', roles: [], optional: ['tablaBoard', 'checkerWhite', 'checkerBlack', 'die1', 'die2', 'die3', 'die4', 'die5', 'die6'] }).catch((e) => console.warn('tabla pack', e));
    const asset = (role: string) => packAsset('gold', role);
    return {
        skin: new GoldSkin(asset),
        create: <T extends object>(type: Buildable<T>, settings?: object) => host.create(type as never, settings as never) as T,
        cards: { back: asset('cardBack'), faces: Object.fromEntries(deck.map((card) => [cardCode(card), asset(cardFaceRole(card))])), style: 'classic' },
    };
}

function readPage(): string | null {
    try {
        return localStorage.getItem(PAGE_KEY);
    } catch {
        return null;
    }
}

function writePage(id: string): void {
    try {
        localStorage.setItem(PAGE_KEY, id);
    } catch {
        /* not remembered */
    }
}

function readSheet(): boolean {
    try {
        return localStorage.getItem(SHEET_KEY) === 'collapsed';
    } catch {
        return false;
    }
}

function writeSheet(collapsed: boolean): void {
    try {
        localStorage.setItem(SHEET_KEY, collapsed ? 'collapsed' : 'open');
    } catch {
        /* not remembered */
    }
}

main().catch((error: unknown) => {
    console.error(error);
    document.body.append(h('pre', { class: 'fatal' }, `Грешка при стартиране:\n${String((error as Error)?.stack ?? error)}`));
});
