import { distinctUntilChanged, interval, map, timer, type Subscription } from 'rxjs';
import { fadeShown, type BoardPieces, type Modal, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { fitBoardColumn, fitFrame, isWide, placeInTopRow, type Placeable } from '../base/FrameLayout';
import { boardMove, stepBetween } from './boardMoves';
import { ChessFactory, type ChessComponents } from './ChessFactory';
import type { GameNetwork } from '../base/GameNetwork';
import type { OnlineView } from './server';
import { inCheck } from './rules';
import type { ChessLogic } from './ChessLogic';
import { DEFAULT_CHESS_CONFIG, type ChessConfig } from './config';
import { timeLeft } from './moves';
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
 * - board taps → selection → MOVE; button → NEW_GAME; menu
 * - logic announcements (started, moved, game over) → board, banner
 * - the logic's state → clocks, whose turn, the buttons
 */
export class ChessGame extends Game<ChessConfig, ChessCommands, ChessOutput> {
    private readonly factory: ChessFactory;
    private network: GameNetwork | null = null;
    private online: OnlineView | null = null;
    /** The open „Няма свободен играч“ question: it goes away when an opponent came after all. */
    private botQuestion: Modal | null = null;
    private get context() {
        return this.network ? this.online?.context : this.logic.snapshot?.context;
    }

    /** Online: an empty table while our server looks for an opponent. */
    private searching(): void {
        this.online = null;
        this.select(null);
        this.showTurn(null);
        this.parts.botName.commands.emit('setText', 'Съперник');
        this.parts.board.commands.emit('setPosition', Array(64).fill(null));
        this.shownPieces = null;
        this.showBanner({ title: 'Търсене на съперник…' });
    }

    private join(): void {
        if (!this.network) return;
        this.searching();
        void this.network.request('chess:join').catch(() => this.showBanner({ title: 'Няма връзка' }));
    }

    /**
     * „Нова игра“ online: a new game with the same opponent, which starts when the opponent agrees too (colours
     * swapped); with the opponent gone, a new opponent.
     */
    private newOnlineGame(): void {
        if (!this.network) return;
        if (!this.online) return this.join();
        void this.network
            .request('chess:rematch', { revision: this.online.revision })
            .catch(() => this.flash({ title: 'Действието не е прието' }));
    }

    /** „Напусни масата“: an unfinished game is lost, the opponent is told, and our server looks for a new opponent. */
    private leaveTable(): void {
        if (!this.network) return;
        this.searching();
        void this.network.request('chess:leave').catch(() => this.showBanner({ title: 'Няма връзка' }));
    }

    /** Nobody else came: the player decides whether a bot takes the seat (our server asks only once per wait). */
    private offerBot(): void {
        if (!this.network || this.online) return;
        this.botQuestion = this.factory.dialog({
            title: 'Няма свободен играч',
            message: 'Да играеш ли с бот, вместо да чакаш?',
            buttons: [
                { label: 'Игра с бот', value: 'bot', gold: true },
                { label: 'Чакай играч', value: 'wait' },
            ],
        });
        this.openDialog(this.botQuestion, (value) => {
            this.botQuestion = null;
            void this.network?.request(value === 'bot' ? 'chess:bot' : 'chess:wait').catch(() => undefined);
        });
    }

    /** The opponent asks for a new game: accept (it starts at once) or not now. */
    private offerRematch(): void {
        this.openDialog(
            this.factory.dialog({
                title: 'Нова игра?',
                message: 'Съперникът предлага нова игра от началото. Цветовете се сменят.',
                buttons: [
                    { label: 'Приеми', value: 'yes', gold: true },
                    { label: 'Не сега', value: 'no' },
                ],
            }),
            (value) => {
                if (value === 'yes') this.newOnlineGame();
            }
        );
    }

    private remote(action: string, payload: Record<string, number> = {}): void {
        if (!this.online || this.online.context.result) return;
        void this.network
            ?.request('chess:' + action, { ...payload, revision: this.online.revision })
            .catch(() => this.flash({ title: 'Действието не е прието' }));
    }

    /** Somebody only watches: the texts speak about this player. */
    private watched: string | undefined;

    private displayOnline(view: OnlineView): void {
        if (view.watching !== undefined && this.watched === undefined) this.namePlayers([], (this.watched = view.watching));
        const rival = this.watched !== undefined && (view.opponentBot ? 'Бот ' + view.opponentBot : view.opponentName);
        const ctx = view.context;
        const me = ctx.rules.playerColor;
        const last = this.online?.context.lastMove;
        const asked = view.rematch !== undefined && view.rematch !== me && !view.opponentLeft && this.online?.rematch !== view.rematch;
        if (this.botQuestion) {
            this.closeDialog(this.botQuestion);
            this.botQuestion = null;
        }
        ctx.turnStartedAt += Date.now() - view.now;
        this.online = view;
        const turned = this.orient(me === 'w');
        this.hideBanner();
        this.select(null);
        const board = this.parts.board.commands;
        this.showOnline(ctx.position.board, turned ? null : ctx.lastMove);
        board.emit('setLastMove', ctx.lastMove ? { from: ctx.lastMove.from, to: ctx.lastMove.to } : null);
        const check = inCheck(ctx.position);
        board.emit('setCheck', check ? kingSquare(ctx.position.board, ctx.position.turn) : null);
        if (ctx.lastMove && (last?.from !== ctx.lastMove.from || last?.to !== ctx.lastMove.to)) {
            this.notify('moved', { by: ctx.position.turn === me ? 'bot' : 'player', capture: !!ctx.lastMove.captured, check });
        }
        // Ratings where the platform keeps them (people and bot-players alike), after the name.
        const rated = (text: string, rating?: number) => (rating === undefined ? text : text + ' · ' + Math.round(rating));
        this.parts.playerName.commands.emit('setText', rated((this.watched ?? 'Ти') + (me === 'w' ? ' · бели' : ' · черни'), view.rating));
        // A bot that took the seat (no player came) says so; a player by the name from the lobby, else by the colour.
        this.parts.botName.commands.emit('setText', view.opponentBot ? 'Бот ' + view.opponentBot : rated(view.opponentName ?? (me === 'w' ? 'Черни' : 'Бели'), view.opponentRating));
        this.showClocks();
        const phase = ctx.result ? 'over' : ctx.position.turn === me ? 'playerTurn' : 'botTurn';
        this.showTurn(phase);
        this.notify('phase', phase);
        if (ctx.result) this.onGameOver(ctx.result, me);
        else if (check) this.flash({ title: this.config.texts.check });
        if (view.opponentLeft) {
            const { result } = view.context;
            const walkover = result?.reason === 'resign' && result.winner === me;
            if (rival) this.showBanner({ title: walkover ? `${this.watched} печели! ${rival} напусна` : `${rival} напусна масата`, tone: 'info' });
            else             this.showBanner({ title: walkover ? 'Печелиш! Съперникът напусна' : 'Съперникът напусна масата', subtitle: '„Нова игра“ търси друг играч', tone: walkover ? 'success' : 'info' });
        }
        else if (view.rematch === me) this.showBanner({ title: 'Чакаме съперника', subtitle: 'Новата игра започва, когато и той приеме', tone: 'info' });
        if (asked) this.offerRematch();
    }
    /** The player's own pieces at the bottom: black online turns the board (its picture with the labels for that side). */
    /** True when the board was turned. */
    private orient(whiteBottom: boolean): boolean {
        const board = this.parts.board;
        if (board.settings.whiteBottom === whiteBottom) return false;
        board.configure({ whiteBottom, assets: { board: this.factory.boardPicture(whiteBottom) } });
        this.parts.turn.configure({ assets: { icon: this.factory.pieceAssets[whiteBottom ? 'wN' : 'bN'] } });
        return true;
    }

    /** The server sends whole positions: one move further is shown as that move, the same one is left alone. */
    private showOnline(pieces: BoardPieces, last: Move | null): void {
        const before = this.shownPieces;
        this.shownPieces = [...pieces];
        const step = before && last ? stepBetween(before, pieces, last) : null;
        if (step === 'same') return;
        const board = this.parts.board.commands;
        if (step) board.emit('move', step);
        else board.emit('setPosition', pieces);
    }

    /** What the board shows in an online game. */
    private shownPieces: BoardPieces | null = null;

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
        const url = this.host.page.param('server');
        if (url && /^wss?:\/\//.test(url) && this.host.network) {
            if (this.network) return this.newOnlineGame();
            const net = (this.network = this.host.network({ url }));
            this.listen(net.messages<OnlineView>('chess:view'), (view) => this.displayOnline(view));
            this.listen(net.messages('chess:botOffer'), () => this.offerBot());
            this.listen(net.state$, (state) => {
                if (state === 'open') this.join();
                if (state === 'reconnecting') this.showBanner({ title: 'Възстановяване на връзката…' });
            });
            void net.connect().catch(() => this.showBanner({ title: 'Няма връзка' }));
            return;
        }
        this.orient(true);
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
            p.turn,
            p.buttons,
            p.banner,
        ];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tap'), (square) => this.onSquare(square));
        this.listen(p.buttons.output.on('action'), () => {
            if (this.network) return this.newOnlineGame();
            this.logic.send({ type: 'NEW_GAME' });
        });
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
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

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends ChessEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) =>
            this.listen(this.logic.on$(type), handler);
        on('started', (e) => this.onStarted(e));
        on('moved', (e) => this.onMoved(e));
        on('gameOver', (e) => this.onGameOver(e.result, e.playerColor));
    }

    private onStarted({ position }: Emitted<'started'>): void {
        this.select(null);
        this.hideBanner();
        const board = this.parts.board.commands;
        board.emit('setPosition', position.board);
        board.emit('setLastMove', null);
        board.emit('setCheck', null);
    }

    private onMoved({ move, position, check, by }: Emitted<'moved'>): void {
        this.select(null);
        const board = this.parts.board.commands;
        board.emit('move', boardMove(move, position.board[move.to] ?? move.piece));
        board.emit('setLastMove', { from: move.from, to: move.to });
        board.emit('setCheck', check ? kingSquare(position.board, position.turn) : null);
        if (check) this.flash({ title: this.config.texts.check });
        this.notify('moved', { by, capture: Boolean(move.captured), check });
    }

    private onGameOver(result: Outcome, playerColor: Color): void {
        const t = this.config.texts;
        const draw = result.winner === null;
        const win = result.winner === playerColor;
        this.select(null);
        this.showBanner({
            title: draw ? t.drawn : win ? t.won : this.network && !this.watched ? 'Съперникът печели' : t.lost,
            subtitle: t.reasons[result.reason],
            tone: draw ? 'info' : win ? 'success' : 'danger',
        });
        this.notify('gameOver', { win, draw });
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
        this.listen(this.logic.state$, () => this.showClocks());
    }

    /** „ТВОЙ ХОД“ on your turn; the bot's portrait glows on its turn; replay after the game. */
    private showTurn(phase: ChessPhase | null): void {
        const t = this.config.texts;
        const p = this.parts;
        p.turn.commands.emit('setText', phase === 'botTurn' ? (this.network ? (this.watched && this.online ? `Ход на ${this.online.opponentBot ?? this.online.opponentName ?? 'съперника'}` : 'Ход на съперника') : t.botTurn) : t.yourTurn);
        const turn = phase === 'playerTurn' || phase === 'botTurn';
        // dimmer on the bot's turn; a line that comes fades in to that alpha
        if (turn) p.turn.alpha = phase === 'playerTurn' ? 1 : 0.6;
        fadeShown(p.turn, turn);
        p.playerPortrait.commands.emit('setActive', phase === 'playerTurn');
        p.botPortrait.commands.emit('setActive', phase === 'botTurn');
        // replay shares the turn line's place: it fades in when the game is over
        if (phase === 'over') p.buttons.commands.emit('showOnly', ['NEW_GAME']);
        fadeShown(p.buttons, phase === 'over');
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

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        this.openDialog(
            this.factory.dialog({
                title: m.title,
                message,
                buttons: [
                    { label: m.newGame, value: 'new', gold: true },
                    // Online: leave this opponent and look for a new one.
                    ...(this.network ? [{ label: 'Напусни масата', value: 'leave' }] : []),
                    { label: m.rules, value: 'rules' },
                    { label: m.back, value: 'back' },
                ],
            }),
            (value) => {
                if (value === 'new') this.restart();
                if (value === 'leave') this.leaveTable();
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
            this.network ? 'Белите започват. За всеки ход имаш 30 секунди. Изтекат ли или напуснеш масата, губиш.' : this.config.texts.rules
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

        const { place, center, inset, bottom, middle } = fitBoardColumn(size, p.board, 70, 128);
        place(p.menu, 10, 8);
        if (!placeInTopRow(size, p.title, true)) place(p.title, 200, 32);
        place(p.botPortrait, 46, inset + 35);
        place(p.botName, 90, inset + 15);
        place(p.botClock, 280, inset + 12);
        place(p.playerPortrait, 46, bottom + 35);
        place(p.playerName, 90, bottom + 15);
        place(p.playerClock, 280, bottom + 12);
        center(p.turn, bottom + 74);
        center(p.buttons, bottom + 74);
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
        const row = (portrait: Placeable, name: Placeable, clock: Placeable, y: number) => {
            place(portrait, x0 + 36, y + 20);
            place(name, x0 + 80, y);
            place(clock, x0 + 270, y - 3);
        };
        row(p.botPortrait, p.botName, p.botClock, by + 10);
        center(p.turn, pc, by + bh / 2 - 34);
        row(p.playerPortrait, p.playerName, p.playerClock, by + bh / 2 + 34);
        center(p.buttons, pc, by + bh - 44);
    }
}

function clockText(ms: number): string {
    const total = Math.ceil(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
