import { distinctUntilChanged, interval, map, timer, type Subscription } from 'rxjs';
import { fadeShown, type BoardMove, type Modal, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitBoardColumn, fitFrame, isWide, placeInTopRow, type Placeable } from '../base/FrameLayout';
import { DamaFactory, type DamaComponents } from './DamaFactory';
import type { DamaLogic } from './DamaLogic';
import { DEFAULT_DAMA_CONFIG, type DamaConfig } from './config';
import { capturedCounts, movablePieces, targetsOf, timeLeft } from './moves';
import { colorOf, legalMoves, other, type Color, type Move, type Outcome } from './rules';
import type { DamaEmitted, DamaPhase } from './types';

export interface DamaCommands {
    /** Start a new game. */
    restart: void;
}

export interface DamaOutput {
    phase: DamaPhase;
    moved: { by: 'player' | 'bot'; capture: boolean; crowned: boolean };
    gameOver: { win: boolean; draw: boolean };
}

type Snapshot = NonNullable<DamaLogic['snapshot']>;
type Emitted<T extends DamaEmitted['type']> = Extract<DamaEmitted, { type: T }>;

const PHASES: DamaPhase[] = ['playerTurn', 'botTurn', 'over'];
/** The screen is laid out on this frame (the chess design's), scaled to fit. */
const FRAME = { width: 400, height: 808 };
const CLOCK_TICK_MS = 250;
const FLASH_MS = 1500;

/**
 * Дама (draughts) against the bot Георги, on the chess screen's layout and look.
 * Tap a piece: its moves show as dots (when a capture is possible, only capturing pieces move);
 * tap a dot to move – a chain of jumps is made in one go. The factory builds the components and
 * the logic; this class connects them:
 * - board taps → selection → MOVE; buttons → RESIGN / OFFER_DRAW / NEW_GAME; menu
 * - logic announcements (started, moved, game over) → board, trays, banner
 * - the logic's state → clocks, whose turn (or „ВЗЕМИ!“), the buttons
 */
export class DamaGame extends Game<DamaConfig, DamaCommands, DamaOutput> {
    private readonly factory: DamaFactory;
    private parts!: DamaComponents;
    private logic!: DamaLogic;
    private selected: number | null = null;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;

    constructor(settings: Settings<DamaConfig> | undefined, host: GameHost) {
        super('Dama', DEFAULT_DAMA_CONFIG, settings, host);
        this.factory = new DamaFactory(host, this.config);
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
        this.bindState();
        this.listen(interval(CLOCK_TICK_MS), () => this.showClocks());
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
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

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.title, p.menu, p.botName, p.botClock, p.botPortrait, p.board, p.playerName, p.playerClock, p.playerPortrait, p.playerCaptures, p.botCaptures, p.turn, p.buttons, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tap'), (square) => this.onSquare(square));
        this.listen(p.buttons.output.on('action'), (id) => this.onButton(id));
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
    }

    /**
     * Tap: pick one of your pieces that can move (its moves show), tap a target to move, tap elsewhere to drop it.
     * A piece of yours that may not move now (another one must capture) flashes „ВЗЕМИ!“.
     */
    private onSquare(square: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || !this.logic.snapshot?.hasTag('playerTurn')) return;
        const piece = ctx.position.board[square];
        if (this.selected !== null && this.targetsOf(this.selected).includes(square)) {
            const from = this.selected;
            this.select(null);
            this.logic.send({ type: 'MOVE', from, to: square });
            return;
        }
        const mine = piece !== null && colorOf(piece) === ctx.rules.playerColor;
        if (mine && !movablePieces(ctx).includes(square) && this.mustCapture()) this.flash({ title: this.config.texts.mustCapture });
        this.select(mine && square !== this.selected && movablePieces(ctx).includes(square) ? square : null);
    }

    private targetsOf(square: number): number[] {
        const ctx = this.logic.snapshot?.context;
        return ctx ? targetsOf(ctx, square) : [];
    }

    /** A capture is possible now, so it is compulsory. */
    private mustCapture(): boolean {
        const pos = this.logic.snapshot?.context.position;
        return Boolean(pos && legalMoves(pos)[0]?.captured.length);
    }

    private select(square: number | null): void {
        this.selected = square;
        this.parts.board.commands.emit('setSelected', square);
        this.parts.board.commands.emit('setTargets', square === null ? [] : this.targetsOf(square));
    }

    private onButton(id: string): void {
        if (id === 'DRAW') return this.logic.send({ type: 'OFFER_DRAW' });
        if (id === 'NEW_GAME') return this.logic.send({ type: 'NEW_GAME' });
        if (id === 'RESIGN') this.confirmResign();
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends DamaEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        on('started', (e) => this.onStarted(e));
        on('moved', (e) => this.onMoved(e));
        on('drawDeclined', () => this.flash({ title: this.config.texts.drawDeclined }));
        on('gameOver', (e) => this.onGameOver(e.result, e.playerColor));
    }

    /** The page opened in the middle of a game: the board as it is. */
    private onResumed({ position, lastMove, rules }: Snapshot['context']): void {
        this.onStarted({ type: 'started', position, playerColor: rules.playerColor });
        this.parts.board.commands.emit('setLastMove', lastMove && { from: lastMove.from, to: lastMove.to });
    }

    /** The player's own pieces are at the bottom: with the black ones the board is turned. */
    private orient(me: Color): void {
        const { board, turn } = this.parts;
        const whiteBottom = me === 'w';
        if (board.settings.whiteBottom === whiteBottom) return;
        board.configure({ whiteBottom, assets: { board: this.factory.boardPicture(whiteBottom) } });
        turn.configure({ assets: { icon: this.factory.pieceAssets[`${me}M`] } });
    }

    private onStarted({ position, playerColor }: Emitted<'started'>): void {
        this.orient(playerColor);
        this.select(null);
        this.hideBanner();
        const board = this.parts.board.commands;
        board.emit('setPosition', position.board);
        board.emit('setLastMove', null);
        this.showCaptured();
    }

    private onMoved({ move, position, by }: Emitted<'moved'>): void {
        this.select(null);
        const board = this.parts.board.commands;
        board.emit('move', boardMove(move, position.board[move.to] ?? move.piece));
        board.emit('setLastMove', { from: move.from, to: move.to });
        if (move.promotes) this.flash({ title: this.config.texts.crowned });
        this.showCaptured();
        this.notify('moved', { by, capture: move.captured.length > 0, crowned: move.promotes });
    }

    private onGameOver(result: Outcome, playerColor: Color): void {
        const t = this.config.texts;
        const draw = result.winner === null;
        const win = result.winner === playerColor;
        this.select(null);
        this.showBanner({ title: draw ? t.drawn : win ? t.won : t.lost, subtitle: t.reasons[result.reason], tone: draw ? 'info' : win ? 'success' : 'danger' });
        this.notify('gameOver', { win, draw });
    }

    private showCaptured(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const me = ctx.rules.playerColor;
        this.parts.playerCaptures.commands.emit('setPieces', capturedCounts(ctx, me));
        this.parts.botCaptures.commands.emit('setPieces', capturedCounts(ctx, other(me)));
    }

    private bindState(): void {
        const watch = <T>(pick: (s: Snapshot) => T, apply: (value: T) => void) => this.listen(this.logic.state$.pipe(map(pick), distinctUntilChanged()), apply);
        watch((s) => PHASES.find((p) => s.hasTag(p)) ?? null, (phase) => {
            if (phase) this.notify('phase', phase);
            this.showTurn(phase);
        });
        this.listen(this.logic.state$, () => {
            this.showCaptured();
            this.showClocks();
        });
    }

    /** „ТВОЙ ХОД“ (or „ВЗЕМИ!“) on your turn; the bot's portrait glows on its turn; buttons for a game / after it. */
    private showTurn(phase: DamaPhase | null): void {
        const t = this.config.texts;
        const p = this.parts;
        p.turn.commands.emit('setText', phase === 'botTurn' ? t.botTurn : phase === 'playerTurn' && this.mustCapture() ? t.mustCapture : t.yourTurn);
        const turn = phase === 'playerTurn' || phase === 'botTurn';
        // dimmer on the bot's turn; a line that comes fades in to that alpha
        if (turn) p.turn.alpha = phase === 'playerTurn' ? 1 : 0.6;
        fadeShown(p.turn, turn);
        p.playerPortrait.commands.emit('setActive', phase === 'playerTurn');
        p.botPortrait.commands.emit('setActive', phase === 'botTurn');
        p.buttons.commands.emit('showOnly', phase === 'over' ? ['NEW_GAME'] : ['RESIGN', 'DRAW']);
        this.layout(this.size);
    }

    /** mm:ss of both clocks; the side to move counts down. */
    private showClocks(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const now = Date.now();
        const running = this.logic.snapshot?.hasTag('over') ? null : ctx.position.turn;
        const left = (c: Color) => (c === running ? timeLeft(ctx, now) : ctx.clocks[c]);
        const me = ctx.rules.playerColor;
        this.parts.playerClock.commands.emit('setText', clockText(left(me)));
        this.parts.botClock.commands.emit('setText', clockText(left(other(me))));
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

        const { place, center, inset, bottom, middle } = fitBoardColumn(size, p.board, 70, 234);
        place(p.menu, 10, 8);
        if (!placeInTopRow(size, p.title, true)) place(p.title, 200, 32);
        place(p.botPortrait, 46, inset + 35);
        place(p.botName, 90, inset + 15);
        place(p.botClock, 280, inset + 12);
        place(p.playerPortrait, 46, bottom + 35);
        place(p.playerName, 90, bottom + 15);
        place(p.playerClock, 280, bottom + 12);
        place(p.playerCaptures, 4, bottom + 70);
        place(p.botCaptures, 204, bottom + 70);
        center(p.turn, bottom + 130);
        center(p.buttons, bottom + 182);
        place(p.banner, 200, middle);
    }

    /** Desktop: the board on the left, the players, the turn and the buttons in a column on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { layoutWidth: bw, layoutHeight: bh } = p.board;
        const H = Math.max(bh + 60, 600);
        const { place, center } = fitFrame(size, { width: bw + 480, height: H });
        const by = (H - bh) / 2;
        const x0 = bw + 70;
        const pc = x0 + 190;
        place(p.board, 30, by);
        place(p.banner, 30 + bw / 2, by + bh / 2);
        place(p.menu, x0, 12);
        if (!placeInTopRow(size, p.title, true)) place(p.title, pc + 30, 36);
        const row = (portrait: Placeable, name: Placeable, clock: Placeable, captures: Placeable, y: number) => {
            place(portrait, x0 + 36, y + 20);
            place(name, x0 + 80, y);
            place(clock, x0 + 270, y - 3);
            place(captures, x0, y + 52);
        };
        row(p.botPortrait, p.botName, p.botClock, p.botCaptures, by + 10);
        center(p.turn, pc, by + bh / 2 - 34);
        row(p.playerPortrait, p.playerName, p.playerClock, p.playerCaptures, by + bh / 2 + 34);
        center(p.buttons, pc, by + bh - 44);
    }
}

/** What the board should animate for a move: the piece through every jump, the pieces it took. */
function boardMove(move: Move, pieceAfter: string): BoardMove {
    return { from: move.from, to: move.to, piece: pieceAfter, via: move.path.slice(0, -1), captured: move.captured };
}

function clockText(ms: number): string {
    const total = Math.ceil(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

