import { interval, type Subscription } from 'rxjs';
import type { BoardTile, Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
import { MahjongFactory, type MahjongComponents } from './MahjongFactory';
import type { MahjongLogic } from './MahjongLogic';
import { DEFAULT_MAHJONG_CONFIG, type MahjongConfig } from './config';
import { freePairs, freeTiles, matches, type Tile } from './rules';
import type { MahjongEmitted, MahjongPhase } from './types';

export interface MahjongCommands {
    /** Start a new game. */
    restart: void;
}

export interface MahjongOutput {
    phase: MahjongPhase;
    selected: void;
    matched: { left: number };
    blocked: void;
    shuffled: void;
    won: { time: number };
}

type Emitted<T extends MahjongEmitted['type']> = Extract<MahjongEmitted, { type: T }>;

const PHASES: MahjongPhase[] = ['playing', 'stuck', 'won'];
/** The screen is laid out on this frame, scaled to fit. */
const FRAME = { width: 400, height: 800 };

/** „1:05“ from milliseconds. */
export function clockText(ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const boardTile = (t: Tile): BoardTile => ({ id: t.id, x: t.x, y: t.y, z: t.z, face: t.face });

/**
 * „Маджонг“ (mahjong solitaire): clear the table by taking pairs of free matching tiles.
 * Tap a free tile to choose it, then its twin to take both. The factory builds the components and the logic;
 * this class connects them:
 * - board taps → choosing (kept here) and MATCH; buttons → HINT / SHUFFLE / UNDO / NEW_GAME; menu
 * - logic announcements (started, matched, restored, shuffled, hint, stuck, won) → board, banner
 * - the logic's state → tiles / pairs left, the clock, dimmed blocked tiles, the buttons
 */
export class MahjongGame extends Game<MahjongConfig, MahjongCommands, MahjongOutput> {
    private readonly factory: MahjongFactory;
    private parts!: MahjongComponents;
    private logic!: MahjongLogic;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;
    private clock: Subscription | null = null;
    private selected: string | null = null;

    constructor(settings: Settings<MahjongConfig> | undefined, host: GameHost) {
        super('Mahjong', DEFAULT_MAHJONG_CONFIG, settings, host);
        this.factory = new MahjongFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindInput();
        this.bindAnnouncements();
        this.listen(this.logic.state$, () => this.showState());
        this.clock = interval(1000).subscribe(() => this.showClock());
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.clock?.unsubscribe();
        this.closeDialog();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.title, p.menu, p.tilesLeft, p.pairs, p.time, p.board, p.buttons, p.banner];
    }

    private phase(): MahjongPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tap'), (id) => this.onTile(id));
        this.listen(p.buttons.output.on('action'), (id) => {
            if (id === 'HINT' || id === 'SHUFFLE' || id === 'UNDO' || id === 'NEW_GAME') this.logic.send({ type: id });
        });
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
    }

    /** A tap on a tile: choose it, take it with the chosen twin, or shake it when it is blocked. */
    private onTile(id: string): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.phase() !== 'playing') return;
        const tile = ctx.tiles.find((t) => t.id === id);
        if (!tile) return;
        if (!freeTiles(ctx.tiles).includes(tile)) {
            this.parts.board.commands.emit('shake', id);
            this.notify('blocked');
            return;
        }
        const chosen = ctx.tiles.find((t) => t.id === this.selected);
        if (chosen && chosen.id !== id && matches(chosen.face, tile.face)) {
            this.select(null);
            this.logic.send({ type: 'MATCH', a: chosen.id, b: id });
            return;
        }
        this.select(chosen?.id === id ? null : id);
        if (this.selected) this.notify('selected');
    }

    private select(id: string | null): void {
        this.selected = id;
        this.parts.board.commands.emit('setSelected', id);
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends MahjongEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const board = this.parts.board.commands;
        on('started', (e) => {
            this.hideBanner();
            this.select(null);
            board.emit('setTiles', e.tiles.map(boardTile));
        });
        on('matched', (e) => {
            board.emit('setHint', []);
            board.emit('remove', [e.a.id, e.b.id]);
            this.notify('matched', { left: e.left });
        });
        on('restored', (e) => {
            this.hideBanner();
            board.emit('setHint', []);
            board.emit('add', [boardTile(e.a), boardTile(e.b)]);
        });
        on('shuffled', (e) => {
            this.select(null);
            board.emit('setFaces', e.tiles.map(boardTile));
            this.notify('shuffled');
        });
        on('hint', (e) => {
            this.select(null);
            board.emit('setHint', [e.a, e.b]);
        });
        on('stuck', (e) => {
            const t = this.config.texts;
            this.showBanner({ title: t.noPairs, subtitle: e.canShuffle ? t.noPairsHelp : t.deadEnd, tone: 'warning' });
        });
        on('won', (e) => {
            this.showBanner({ title: this.config.texts.won, subtitle: this.config.texts.wonDetails.replace('{time}', clockText(e.time)), tone: 'success' });
            this.notify('won', { time: e.time });
        });
    }

    /** Counters, dimmed tiles and the buttons for the state the logic is in. */
    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const ctx = s.context;
        const p = this.parts;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        if (phase === 'playing') this.hideBanner();
        if (this.selected && !ctx.tiles.some((x) => x.id === this.selected)) this.select(null);
        p.tilesLeft.commands.emit('setText', String(ctx.tiles.length));
        p.pairs.commands.emit('setText', String(freePairs(ctx.tiles).length));
        p.board.commands.emit('setFree', freeTiles(ctx.tiles).map((x) => x.id));
        // the same three buttons while playing (a button never turns into „new game“ under the finger)
        p.buttons.commands.emit('showOnly', phase === 'won' ? ['NEW_GAME'] : ['HINT', 'SHUFFLE', 'UNDO']);
        p.buttons.commands.emit('setEnabled', { id: 'HINT', enabled: phase === 'playing' });
        p.buttons.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.taken.length > 0 });
        this.showClock();
        this.layout(this.size);
    }

    private showClock(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        this.parts.time.commands.emit('setText', clockText((ctx.finishedAt ?? Date.now()) - ctx.startedAt));
    }

    // ---------------------------------------------------------------- banner and dialogs

    private showBanner(message: { title: string; subtitle?: string; tone?: 'info' | 'success' | 'warning' | 'danger' }): void {
        this.parts.banner.commands.emit('show', message);
    }

    private hideBanner(): void {
        this.parts.banner.commands.emit('hide');
    }

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        this.openDialog(
            this.factory.dialog({ title: m.title, message, buttons: [{ label: m.newGame, value: 'new', gold: true }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }] }),
            (value) => {
                if (value === 'new') this.logic.send({ type: 'NEW_GAME' });
                if (value === 'rules') this.rulesNext = true;
            },
        );
    }

    private openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        if (this.dialog) {
            dialog.destroy({ children: true }); // one dialog at a time: the new one is not shown, so free it
            return;
        }
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            this.openRulesIfAsked();
        });
    }

    /** „Правила“ in the menu: the rules open once the menu has faded out (its `closed`), not after a guessed delay. */
    private openRulesIfAsked(): void {
        if (!this.rulesNext) return;
        this.rulesNext = false;
        this.openMenu(this.config.texts.rules);
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        this.dialog?.commands.emit('setScreen', size);
        if (isWide(size)) return this.layoutWide(size);

        const scale = Math.min(width / FRAME.width, height / FRAME.height);
        const left = (width - FRAME.width * scale) / 2;
        const top = (height - FRAME.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };

        place(p.menu, 10, 8);
        if (!placeInTopRow(size, p.title, true)) place(p.title, FRAME.width / 2, 34);
        const plates = [p.tilesLeft, p.pairs, p.time];
        plates.forEach((plate, i) => place(plate, 8 + i * 130, 82));
        const boardTop = 146;
        place(p.board, (FRAME.width - p.board.layoutWidth) / 2, boardTop);
        place(p.buttons, (FRAME.width - p.buttons.layoutWidth) / 2, boardTop + p.board.layoutHeight + 28);
        place(p.banner, FRAME.width / 2, boardTop + p.board.layoutHeight / 2);
    }

    /** Desktop: the tiles on the left, the counters and the buttons in a column on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { layoutWidth: bw, layoutHeight: bh } = p.board;
        const H = Math.max(bh + 60, 520);
        const controls = p.buttons.layoutWidth;
        const { place, center } = fitFrame(size, { width: bw + 90 + controls, height: H });
        const by = (H - bh) / 2;
        const pc = bw + 60 + controls / 2;
        place(p.board, 30, by);
        place(p.banner, 30 + bw / 2, by + bh / 2);
        place(p.menu, bw + 60, 12);
        if (!placeInTopRow(size, p.title, true)) place(p.title, pc + 20, 38);
        [p.tilesLeft, p.pairs, p.time].forEach((plate, i) => center(plate, pc, 130 + i * 56));
        center(p.buttons, pc, H - by - 50);
    }
}
