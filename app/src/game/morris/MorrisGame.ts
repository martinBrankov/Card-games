import { Subscription, timer } from 'rxjs';
import type { Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide, placeInTopRow, type Placeable } from '../base/FrameLayout';
import { HAND_FIELD, MorrisFactory, type MorrisComponents } from './MorrisFactory';
import type { MorrisLogic } from './MorrisLogic';
import { DEFAULT_MORRIS_CONFIG, type MorrisConfig } from './config';
import { movablePoints, removablePoints, targetsOf } from './moves';
import { COUNT, PIECES, other, stage, type Color, type Outcome } from './rules';
import type { MorrisEmitted, MorrisPhase } from './types';

export interface MorrisCommands {
    /** Start a new game. */
    restart: void;
}

export interface MorrisOutput {
    phase: MorrisPhase;
    moved: { by: 'player' | 'bot'; mill: boolean };
    removed: { mine: boolean };
    gameOver: { win: boolean; draw: boolean };
}

type Emitted<T extends MorrisEmitted['type']> = Extract<MorrisEmitted, { type: T }>;

const PHASES: MorrisPhase[] = ['playerTurn', 'playerRemove', 'botTurn', 'over'];
/** The screen is laid out on this frame (like Шах), scaled to fit. */
const FRAME = { width: 400, height: 808 };
const FLASH_MS = 1300;

/**
 * „Дама“ (nine men's morris) against the bot Георги.
 * Place your pieces by tapping empty points, then move them (tap a glowing piece, then a dot); after a
 * mill tap one of the glowing pieces of Георги to take it. The factory builds the components and the
 * logic; this class connects them:
 * - board taps → MOVE / REMOVE; buttons → RESIGN / OFFER_DRAW / NEW_GAME; menu
 * - logic announcements (started, moved, removed, game over) → board, trays, banner
 * - the logic's state → whose turn and what to do (the plate), glowing pieces and dots
 */
export class MorrisGame extends Game<MorrisConfig, MorrisCommands, MorrisOutput> {
    private readonly factory: MorrisFactory;
    private parts!: MorrisComponents;
    private logic!: MorrisLogic;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;
    /** Which board piece (id) stands on each point, and the ids still in each hand. */
    private ids = new Map<number, string>();
    private hands: Record<Color, string[]> = { w: [], b: [] };
    private taken: Record<Color, number> = { w: 0, b: 0 };
    private selected: number | null = null;
    /** Delayed table effects of the current game; a new game (`started`) and leaving cancel them. */
    private pending = new Subscription();

    constructor(settings: Settings<MorrisConfig> | undefined, host: GameHost) {
        super('Morris', DEFAULT_MORRIS_CONFIG, settings, host);
        this.factory = new MorrisFactory(host, this.config);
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
        this.listen(this.logic.state$, () => this.showTurn());
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.pending.unsubscribe();
        this.bannerTimer?.unsubscribe();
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

    /** Run `fn` after `ms`, unless a new game starts or the game is left first. */
    private later(ms: number, fn: () => void): void {
        this.pending.add(timer(ms).subscribe(fn));
    }

    private cancelPending(): void {
        this.pending.unsubscribe();
        this.pending = new Subscription();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.title, p.menu, p.botName, p.botCaptures, p.botPortrait, p.board, p.playerName, p.playerCaptures, p.playerPortrait, p.turn, p.buttons, p.banner];
    }

    private phase(): MorrisPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tapPiece'), (id) => this.onPiece(id));
        this.listen(p.board.output.on('tapField'), (field) => this.onPoint(field));
        this.listen(p.buttons.output.on('action'), (id) => {
            if (id === 'DRAW') this.logic.send({ type: 'OFFER_DRAW' });
            if (id === 'NEW_GAME') this.logic.send({ type: 'NEW_GAME' });
            if (id === 'RESIGN') this.confirmResign();
        });
        this.listen(p.menu.output.on('action'), () => this.openMenu());
    }

    private pointOf(id: string): number | null {
        for (const [point, x] of this.ids) if (x === id) return point;
        return null;
    }

    /** A tap on a piece: take it after a mill, or pick one of yours to move. */
    private onPiece(id: string): void {
        const ctx = this.logic.snapshot?.context;
        const point = this.pointOf(id);
        if (!ctx || point === null) return;
        if (this.phase() === 'playerRemove') {
            this.logic.send({ type: 'REMOVE', at: point });
            return;
        }
        if (this.phase() !== 'playerTurn' || stage(ctx.position) === 'place') return;
        this.selected = movablePoints(ctx).includes(point) && point !== this.selected ? point : null;
        this.showTurn();
    }

    /** A tap on an empty point: place a piece there, or move the picked one there. */
    private onPoint(field: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || field >= COUNT || this.phase() !== 'playerTurn') return;
        if (stage(ctx.position) === 'place') {
            this.logic.send({ type: 'MOVE', from: null, to: field });
            return;
        }
        if (this.selected !== null && targetsOf(ctx, this.selected).includes(field)) {
            const from = this.selected;
            this.selected = null;
            this.logic.send({ type: 'MOVE', from, to: field });
        }
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends MorrisEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.onStarted());
        on('moved', (e) => this.onMoved(e));
        on('removed', (e) => this.onRemoved(e));
        on('drawDeclined', () => this.flash({ title: this.config.texts.drawDeclined }));
        on('gameOver', (e) => this.onGameOver(e.result, e.playerColor));
    }

    private onStarted(): void {
        this.cancelPending();
        this.hideBanner();
        this.selected = null;
        this.ids.clear();
        this.taken = { w: 0, b: 0 };
        const pieces = [];
        for (const color of ['w', 'b'] as const) {
            this.hands[color] = Array.from({ length: PIECES }, (_, i) => `${color}${i}`);
            pieces.push(...this.hands[color].map((id, i) => ({ id, kind: color, field: HAND_FIELD[color] + i })));
        }
        this.parts.board.commands.emit('setPieces', pieces);
        this.showTaken();
    }

    private onMoved({ color, from, to, mill, by }: Emitted<'moved'>): void {
        const id = from === null ? this.hands[color].pop() : this.ids.get(from);
        if (!id) return;
        if (from !== null) this.ids.delete(from);
        this.ids.set(to, id);
        this.parts.board.commands.emit('move', { id, path: [to] });
        if (mill) this.flash({ title: this.config.texts.mill });
        this.notify('moved', { by, mill });
    }

    private onRemoved({ color, at, by }: Emitted<'removed'>): void {
        const id = this.ids.get(at);
        this.ids.delete(at);
        if (id) this.later(by === 'bot' ? 420 : 0, () => this.parts.board.commands.emit('remove', id));
        this.taken[other(color)]++;
        this.showTaken();
        this.notify('removed', { mine: color === this.logic.snapshot?.context.rules.playerColor });
    }

    private onGameOver(result: Outcome, playerColor: Color): void {
        const t = this.config.texts;
        const draw = result.winner === null;
        const win = result.winner === playerColor;
        this.selected = null;
        this.showBanner({ title: draw ? t.drawn : win ? t.won : t.lost, subtitle: t.reasons[result.reason], tone: draw ? 'info' : win ? 'success' : 'danger' });
        this.notify('gameOver', { win, draw });
    }

    /** The pieces each side has taken, as pictures. */
    private showTaken(): void {
        const me = this.logic.snapshot?.context.rules.playerColor ?? 'w';
        const entries = (by: Color) => (this.taken[by] ? [{ piece: other(by), count: this.taken[by] }] : []);
        this.parts.playerCaptures.commands.emit('setPieces', entries(me));
        this.parts.botCaptures.commands.emit('setPieces', entries(other(me)));
    }

    /** What to do now (the plate), glowing pieces and dots, the buttons, the portraits. */
    private showTurn(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const p = this.parts;
        const ctx = s.context;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        const kind = stage(ctx.position, ctx.rules.playerColor);
        const text = phase === 'playerRemove' ? t.take : phase === 'botTurn' ? t.botTurn : kind === 'place' ? `${t.place} · ${ctx.position.hand[ctx.rules.playerColor]} ${t.inHand}` : kind === 'fly' ? t.fly : t.move;
        p.turn.commands.emit('setText', text);
        p.turn.visible = phase !== 'over';
        p.turn.alpha = phase === 'botTurn' ? 0.6 : 1;
        p.playerPortrait.commands.emit('setActive', phase === 'playerTurn' || phase === 'playerRemove');
        p.botPortrait.commands.emit('setActive', phase === 'botTurn');
        p.buttons.commands.emit('showOnly', phase === 'over' ? ['NEW_GAME'] : ['RESIGN', 'DRAW']);

        let movable: number[] = [];
        let targets: number[] = [];
        if (phase === 'playerRemove') movable = removablePoints(ctx);
        else if (phase === 'playerTurn' && kind === 'place') targets = targetsOf(ctx, null);
        else if (phase === 'playerTurn') {
            if (this.selected !== null && !movablePoints(ctx).includes(this.selected)) this.selected = null;
            movable = this.selected === null ? movablePoints(ctx) : [this.selected];
            targets = this.selected === null ? [] : targetsOf(ctx, this.selected);
        } else this.selected = null;
        p.board.commands.emit('setMovable', movable.flatMap((pt) => this.ids.get(pt) ?? []));
        p.board.commands.emit('setDestinations', targets);
        this.layout(this.size);
    }

    // ---------------------------------------------------------------- banner and dialogs

    private flash(message: { title: string; subtitle?: string }): void {
        this.showBanner(message);
        this.bannerTimer = timer(FLASH_MS).subscribe(() => this.hideBanner());
    }

    private showBanner(message: { title: string; subtitle?: string; tone?: 'info' | 'success' | 'warning' | 'danger' }): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
        this.parts.banner.commands.emit('show', message);
    }

    private hideBanner(): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
        this.parts.banner.commands.emit('hide');
    }

    private confirmResign(): void {
        const m = this.config.texts.menu;
        this.openDialog(this.factory.dialog({ title: this.config.texts.confirmResign, buttons: [{ label: m.yes, value: 'yes', gold: true }, { label: m.no, value: 'back' }] }), (value) => {
            if (value === 'yes') this.logic.send({ type: 'RESIGN' });
        });
    }

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        this.openDialog(
            this.factory.dialog({ title: m.title, message, buttons: [{ label: m.newGame, value: 'new', gold: true }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }] }),
            (value) => {
                if (value === 'new') this.restart();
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
        if (!placeInTopRow(size, p.title, true)) place(p.title, FRAME.width / 2, 32);
        place(p.botPortrait, 46, 120);
        place(p.botName, 88, 100);
        place(p.botCaptures, 244, 97);
        place(p.board, (FRAME.width - p.board.layoutWidth) / 2, 206);
        place(p.playerPortrait, 46, 626);
        place(p.playerName, 88, 606);
        place(p.playerCaptures, 244, 603);
        place(p.turn, (FRAME.width - p.turn.layoutWidth) / 2, 700);
        place(p.buttons, (FRAME.width - p.buttons.layoutWidth) / 2, 756);
        place(p.banner, FRAME.width / 2, 376);
    }

    /** Desktop: the board on the left, the players, the turn and the buttons in a column on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { layoutWidth: bw, layoutHeight: bh } = p.board;
        const H = Math.max(bh + 60, 560);
        const { place, center } = fitFrame(size, { width: bw + 480, height: H });
        const by = (H - bh) / 2;
        const x0 = bw + 70;
        const pc = x0 + 190;
        place(p.board, 30, by);
        place(p.banner, 30 + bw / 2, by + bh / 2);
        place(p.menu, x0, 12);
        if (!placeInTopRow(size, p.title, true)) place(p.title, pc + 30, 36);
        const row = (portrait: Placeable, name: Placeable, captures: Placeable, y: number) => {
            place(portrait, x0 + 36, y + 20);
            place(name, x0 + 78, y);
            place(captures, x0 + 234, y - 3);
        };
        row(p.botPortrait, p.botName, p.botCaptures, by + 60);
        center(p.turn, pc, H / 2 - 22);
        row(p.playerPortrait, p.playerName, p.playerCaptures, H / 2 + 60);
        center(p.buttons, pc, H - by - 50);
    }
}
