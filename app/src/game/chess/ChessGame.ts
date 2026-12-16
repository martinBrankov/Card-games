import { distinctUntilChanged, interval, map, timer, type Subscription } from 'rxjs';
import type { BoardMove, Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitFrame, isWide, placeInTopRow, type Placeable } from '../base/FrameLayout';
import { ChessFactory, type ChessComponents } from './ChessFactory';
import type { GameNetwork } from '../base/GameNetwork';
import type { OnlineView } from './server';
import { inCheck } from './rules';
import type { ChessLogic } from './ChessLogic';
import { DEFAULT_CHESS_CONFIG, type ChessConfig } from './config';
import { capturedCounts, timeLeft } from './moves';
import { colorOf, kingSquare, legalMoves, other, type Color, type Move, type Outcome } from './rules';
import type { ChessEmitted, ChessPhase } from './types';

export interface ChessCommands {
    /** Start a new game. */
    restart: void;
}

export interface ChessOutput {
    phase: ChessPhase;
    moved: { by: 'player' | 'bot'; capture: boolean; check: boolean };
    gameOver: { win: boolean; draw: boolean };
}

type Snapshot = NonNullable<ChessLogic['snapshot']>;
type Emitted<T extends ChessEmitted['type']> = Extract<ChessEmitted, { type: T }>;

const PHASES: ChessPhase[] = ['playerTurn', 'botTurn', 'over'];
/** The screen is laid out on this frame (the GPT design), scaled to fit. */
const FRAME = { width: 400, height: 808 };
const CLOCK_TICK_MS = 250;
const FLASH_MS = 1500;

/**
 * Chess against the bot Георги, in the GPT chess design.
 * Tap a piece: its moves show as dots; tap a dot to move. The factory builds the components and
 * the logic; this class connects them:
 * - board taps → selection → MOVE; buttons → RESIGN / OFFER_DRAW / NEW_GAME; menu
 * - logic announcements (started, moved, game over) → board, trays, banner
 * - the logic's state → clocks, whose turn, the buttons
 */
export class ChessGame extends Game<ChessConfig, ChessCommands, ChessOutput> {
    private readonly factory: ChessFactory;
    private network: GameNetwork | null = null;
    private online: OnlineView | null = null;
    private get context() {
        return this.network ? this.online?.context : this.logic.snapshot?.context;
    }

    private join(): void {
        if (!this.network) return;
        this.online = null;
        this.select(null);
        this.showTurn(null);
        this.parts.buttons.commands.emit('showOnly', []);
        this.parts.botName.commands.emit('setText', 'Съперник');
        this.parts.board.commands.emit('setPosition', Array(64).fill(null));
        this.showBanner({ title: 'Търсене на съперник…' });
        void this.network.request('chess:join').catch(() => this.showBanner({ title: 'Няма връзка' }));
    }

    private remote(action: string, payload: Record<string, number> = {}): void {
        if (!this.online || this.online.context.result) return;
        void this.network
            ?.request('chess:' + action, { ...payload, revision: this.online.revision })
            .catch(() => this.flash({ title: 'Действието не е прието' }));
    }

    private displayOnline(view: OnlineView): void {
        const ctx = view.context;
        const me = ctx.rules.playerColor;
        const last = this.online?.context.lastMove;
        ctx.turnStartedAt += Date.now() - view.now;
        this.online = view;
        this.parts.botName.commands.emit('setText', view.opponentBot ? 'Бот ' + view.opponentBot : 'Съперник');
        this.hideBanner();
        this.select(null);
        const board = this.parts.board.commands;
        board.emit('setPosition', ctx.position.board);
        board.emit('setLastMove', ctx.lastMove ? { from: ctx.lastMove.from, to: ctx.lastMove.to } : null);
        const check = inCheck(ctx.position);
        board.emit('setCheck', check ? kingSquare(ctx.position.board, ctx.position.turn) : null);
        if (ctx.lastMove && (last?.from !== ctx.lastMove.from || last?.to !== ctx.lastMove.to)) {
            this.notify('moved', { by: ctx.position.turn === me ? 'bot' : 'player', capture: !!ctx.lastMove.captured, check });
        }
        this.parts.playerName.commands.emit('setText', me === 'w' ? 'Ти · бели' : 'Ти · черни');
        this.parts.botName.commands.emit('setText', me === 'w' ? 'Черни' : 'Бели');
        this.showCaptured();
        this.showClocks();
        const phase = ctx.result ? 'over' : ctx.position.turn === me ? 'playerTurn' : 'botTurn';
        this.showTurn(phase);
        this.notify('phase', phase);
        if (ctx.result) this.onGameOver(ctx.result, me);
        else if (view.offer) this.flash({ title: view.offer === me ? 'Предложи реми' : 'Приеми с „Реми“' });
        else if (check) this.flash({ title: this.config.texts.check });
    }
    private parts!: ChessComponents;
    private logic!: ChessLogic;
    private selected: number | null = null;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;

    constructor(settings: Settings<ChessConfig> | undefined, host: GameHost) {
        super('Chess', DEFAULT_CHESS_CONFIG, settings, host);
        this.factory = new ChessFactory(host, this.config);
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
        const url = new URLSearchParams(globalThis.location?.search ?? '').get('server');
        if (url && /^wss?:\/\//.test(url) && this.host.network) {
            if (this.network) return this.join();
            const net = (this.network = this.host.network({ url }));
            this.listen(net.messages<OnlineView>('chess:view'), (view) => this.displayOnline(view));
            this.listen(net.state$, (state) => {
                if (state === 'open') this.join();
                if (state === 'reconnecting') this.showBanner({ title: 'Възстановяване на връзката…' });
            });
            void net.connect().catch(() => this.showBanner({ title: 'Няма връзка' }));
            return;
        }
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.bannerTimer?.unsubscribe();
        this.closeDialog();
        this.network?.destroy();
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
        return [
            p.backdrop,
            p.title,
            p.menu,
            p.botName,
            p.botClock,
            p.botPortrait,
            p.board,
            p.playerName,
            p.playerClock,
            p.playerPortrait,
            p.playerCaptures,
            p.botCaptures,
            p.turn,
            p.buttons,
            p.banner,
        ];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tap'), (square) => this.onSquare(square));
        this.listen(p.buttons.output.on('action'), (id) => this.onButton(id));
        this.listen(p.menu.output.on('action'), () => this.openMenu());
    }

    /** Tap: pick one of your pieces (its moves show), tap a target to move, tap elsewhere to drop it. */
    private onSquare(square: number): void {
        const ctx = this.context;
        if (!ctx || ctx.result || ctx.position.turn !== ctx.rules.playerColor) return;
        if (!this.network && !this.logic.snapshot?.hasTag('playerTurn')) return;
        const piece = ctx.position.board[square];
        if (this.selected !== null && this.targetsOf(this.selected).includes(square)) {
            const from = this.selected;
            this.select(null);
            if (this.network) return this.remote('move', { from, to: square });
            this.logic.send({ type: 'MOVE', from, to: square });
            return;
        }
        this.select(piece && colorOf(piece) === ctx.rules.playerColor && square !== this.selected ? square : null);
    }

    private targetsOf(square: number): number[] {
        const pos = this.context?.position;
        return pos
            ? [
                  ...new Set(
                      legalMoves(pos)
                          .filter((m) => m.from === square)
                          .map((m) => m.to)
                  ),
              ]
            : [];
    }

    private select(square: number | null): void {
        this.selected = square;
        this.parts.board.commands.emit('setSelected', square);
        this.parts.board.commands.emit('setTargets', square === null ? [] : this.targetsOf(square));
    }

    private onButton(id: string): void {
        if (this.network && id === 'DRAW') return this.remote('draw');
        if (this.network && id === 'NEW_GAME') return this.join();
        if (id === 'DRAW') return this.logic.send({ type: 'OFFER_DRAW' });
        if (id === 'NEW_GAME') return this.logic.send({ type: 'NEW_GAME' });
        if (id === 'RESIGN') this.confirmResign();
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends ChessEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) =>
            this.listen(this.logic.on$(type), handler);
        on('started', (e) => this.onStarted(e));
        on('moved', (e) => this.onMoved(e));
        on('drawDeclined', () => this.flash({ title: this.config.texts.drawDeclined }));
        on('gameOver', (e) => this.onGameOver(e.result, e.playerColor));
    }

    private onStarted({ position }: Emitted<'started'>): void {
        this.select(null);
        this.hideBanner();
        const board = this.parts.board.commands;
        board.emit('setPosition', position.board);
        board.emit('setLastMove', null);
        board.emit('setCheck', null);
        this.showCaptured();
    }

    private onMoved({ move, position, check, by }: Emitted<'moved'>): void {
        this.select(null);
        const board = this.parts.board.commands;
        board.emit('move', boardMove(move, position.board[move.to] ?? move.piece));
        board.emit('setLastMove', { from: move.from, to: move.to });
        board.emit('setCheck', check ? kingSquare(position.board, position.turn) : null);
        if (check) this.flash({ title: this.config.texts.check });
        this.showCaptured();
        this.notify('moved', { by, capture: Boolean(move.captured), check });
    }

    private onGameOver(result: Outcome, playerColor: Color): void {
        const t = this.config.texts;
        const draw = result.winner === null;
        const win = result.winner === playerColor;
        this.select(null);
        this.showBanner({
            title: draw ? t.drawn : win ? t.won : this.network ? 'Съперникът печели' : t.lost,
            subtitle: t.reasons[result.reason],
            tone: draw ? 'info' : win ? 'success' : 'danger',
        });
        this.notify('gameOver', { win, draw });
    }

    private showCaptured(): void {
        const ctx = this.context;
        if (!ctx) return;
        const me = ctx.rules.playerColor;
        this.parts.playerCaptures.commands.emit('setPieces', capturedCounts(ctx, me));
        this.parts.botCaptures.commands.emit('setPieces', capturedCounts(ctx, other(me)));
    }

    private bindState(): void {
        const watch = <T>(pick: (s: Snapshot) => T, apply: (value: T) => void) =>
            this.listen(this.logic.state$.pipe(map(pick), distinctUntilChanged()), apply);
        watch(
            (s) => PHASES.find((p) => s.hasTag(p)) ?? null,
            (phase) => {
                if (phase) this.notify('phase', phase);
                this.showTurn(phase);
            }
        );
        this.listen(this.logic.state$, () => {
            this.showCaptured();
            this.showClocks();
        });
    }

    /** „ТВОЙ ХОД“ on your turn; the bot's portrait glows on its turn; buttons for a game / after it. */
    private showTurn(phase: ChessPhase | null): void {
        const t = this.config.texts;
        const p = this.parts;
        p.turn.commands.emit('setText', phase === 'botTurn' ? (this.network ? 'Ход на съперника' : t.botTurn) : t.yourTurn);
        p.turn.visible = phase === 'playerTurn' || phase === 'botTurn';
        p.turn.alpha = phase === 'playerTurn' ? 1 : 0.6;
        p.playerPortrait.commands.emit('setActive', phase === 'playerTurn');
        p.botPortrait.commands.emit('setActive', phase === 'botTurn');
        p.buttons.commands.emit('showOnly', phase === 'over' ? ['NEW_GAME'] : ['RESIGN', 'DRAW']);
        this.layout(this.size);
    }

    /** mm:ss of both clocks; the side to move counts down. */
    private showClocks(): void {
        const ctx = this.context;
        if (!ctx) return;
        const now = Date.now();
        const running = ctx.result ? null : ctx.position.turn;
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
        this.openDialog(
            this.factory.dialog({
                title: this.config.texts.confirmResign,
                buttons: [
                    { label: m.yes, value: 'yes', gold: true },
                    { label: m.no, value: 'back' },
                ],
            }),
            (value) => {
                if (value === 'yes' && this.network) return this.remote('resign');
                if (value === 'yes') this.logic.send({ type: 'RESIGN' });
            }
        );
    }

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        this.openDialog(
            this.factory.dialog({
                title: m.title,
                message,
                buttons: [
                    { label: m.newGame, value: 'new', gold: true },
                    { label: m.rules, value: 'rules' },
                    { label: m.back, value: 'back' },
                ],
            }),
            (value) => {
                if (value === 'new') this.restart();
                if (value === 'rules') this.rulesNext = true;
            }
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
        this.openMenu(
            this.network ? 'Белите започват. Всеки разполага с 5 минути. За реми и двамата потвърждават с „Реми“.' : this.config.texts.rules
        );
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
        // opponent row, board, your row
        place(p.botPortrait, 46, 112);
        place(p.botName, 90, 92);
        place(p.botClock, 280, 89);
        place(p.board, (FRAME.width - p.board.layoutWidth) / 2, 154);
        place(p.playerPortrait, 46, 592);
        place(p.playerName, 90, 572);
        place(p.playerClock, 280, 569);
        place(p.playerCaptures, 4, 634);
        place(p.botCaptures, FRAME.width - 4 - p.botCaptures.layoutWidth, 634);
        place(p.turn, (FRAME.width - p.turn.layoutWidth) / 2, 704);
        place(p.buttons, (FRAME.width - p.buttons.layoutWidth) / 2, 758);
        place(p.banner, FRAME.width / 2, 350);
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

/** What the board should animate for a move: the piece, a castling rook, a pawn taken en passant. */
function boardMove(move: Move, pieceAfter: string): BoardMove {
    const out: BoardMove = { from: move.from, to: move.to, piece: pieceAfter };
    if (move.castle) {
        const home = colorOf(move.piece) === 'w' ? 0 : 56;
        out.rook = move.castle === 'K' ? { from: home + 7, to: home + 5 } : { from: home, to: home + 3 };
    }
    if (move.enPassant) out.removed = move.to + (colorOf(move.piece) === 'w' ? -8 : 8);
    return out;
}

function clockText(ms: number): string {
    const total = Math.ceil(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
