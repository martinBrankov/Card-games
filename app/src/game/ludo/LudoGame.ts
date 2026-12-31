import { Subscription, distinctUntilChanged, map, timer } from 'rxjs';
import { fadeShown, type Modal, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { showTaken } from '../base/emptySeats';
import { fromSide } from '../base/sides';
import { fitBoardColumn, fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
import { KINDS, LudoFactory, type LudoComponents } from './LudoFactory';
import type { LudoLogic } from './LudoLogic';
import { DEFAULT_LUDO_CONFIG, type LudoConfig } from './config';
import { boardPieces, fieldOf, pieceId } from './geometry';
import { GLIDE_MS, ROLL_MS, movesNow, walkMs } from './moves';
import { YARD, stepsOf } from './rules';
import type { LudoEmitted, LudoPhase } from './types';

export interface LudoCommands {
    /** Start a new game. */
    restart: void;
}

export interface LudoOutput {
    phase: LudoPhase;
    rolled: { value: number };
    moved: { mine: boolean; knocked: boolean };
    gameOver: { win: boolean };
}

type Snapshot = NonNullable<LudoLogic['snapshot']>;
type Emitted<T extends LudoEmitted['type']> = Extract<LudoEmitted, { type: T }>;

const PHASES: LudoPhase[] = ['playerRoll', 'playerMove', 'botTurn', 'over'];
/** The screen is laid out on this frame (like the other board games), scaled to fit. */
const FRAME = { width: 400, height: 808 };
const FLASH_MS = 1300;
/** The die where it is thrown (the middle of the board) and beside the portrait of whoever plays it. */
const THROWN_SCALE = 1.25;
const OWNED_SCALE = 0.66;

/**
 * „Не се сърди, човече“: you (red, bottom-left) against Георги, Иван and Елена.
 * Tap „ХВЪРЛИ“, then tap one of the glowing pawns. The factory builds the components and the logic;
 * this class connects them:
 * - button / board taps → ROLL / MOVE; menu
 * - logic announcements (started, rolled, moved, passed, game over) → dice, board, banner
 * - the logic's state → whose turn (portrait glow, the plate), the roll button, the pawns you may move
 */
export class LudoGame extends Game<LudoConfig, LudoCommands, LudoOutput> {
    private readonly factory: LudoFactory;
    private parts!: LudoComponents;
    private logic!: LudoLogic;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private dialog: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;
    /** Counts the turns shown: an older one that still waits for the table is not shown any more. */
    private turnShown = 0;
    /** Counts the throws, for the same reason. */
    private throws = 0;
    /** Whose portrait the die lies at; null: the middle of the board. */
    private dieOwner: number | null = null;
    private placeDie: () => void = () => undefined;
    /** How long the last move is seen (ms). */
    private walking = 0;
    /** The pawn picture of each seat as this player sees them. */
    private pawns: string[] = [];

    constructor(settings: Settings<LudoConfig> | undefined, host: GameHost) {
        super('Ludo', DEFAULT_LUDO_CONFIG, settings, host);
        this.factory = new LudoFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.pawns = this.factory.pawns;
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindInput();
        this.bindAnnouncements();
        this.bindState();
    }

    /** Everybody sits at the bottom left with their own colour: the board turns so that its corner of that colour is there. */
    protected override takeSide(side: number): void {
        this.pawns = fromSide(this.factory.pawns, side);
        this.parts.board.configure({ turns: side });
        this.parts.names.forEach((name, seat) => name.configure({ assets: { icon: this.pawns[seat] } }));
        this.parts.turn.configure({ assets: { icon: this.pawns[this.logic.snapshot?.context.turn ?? 0] } });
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
        return [p.backdrop, p.title, p.menu, ...p.names, ...p.portraits, p.board, p.tray, p.dice, p.turn, p.buttons, p.banner];
    }

    private get human(): number {
        return this.logic.snapshot?.context.rules.humanSeat ?? 0;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.board.output.on('tapPiece'), (id) => this.onPiece(id));
        this.listen(p.buttons.output.on('action'), (id) => {
            if (id === 'ROLL') this.logic.send({ type: 'ROLL' });
            if (id === 'NEW_GAME') this.logic.send({ type: 'NEW_GAME' });
        });
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
    }

    /** A tap on one of your pawns that may move plays it. */
    private onPiece(id: string): void {
        const s = this.logic.snapshot;
        if (!s?.hasTag('playerMove')) return;
        const [seat, piece] = id.split('-').map(Number);
        if (seat !== this.human) return;
        this.logic.send({ type: 'MOVE', piece });
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends LudoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        this.listen(this.parts.dice.output.on('landed'), () => this.parts.buttons.commands.emit('setEnabled', { id: 'ROLL', enabled: true }));
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        on('started', (e) => this.onStarted(e));
        on('rolled', (e) => this.onRolled(e));
        on('moved', (e) => this.onMoved(e));
        on('passed', (e) => {
            if (e.player === this.human) this.flash({ title: this.config.texts.noMove });
        });
        on('gameOver', (e) => this.onGameOver(e));
    }

    /** The page opened in the middle of a game: the board as it is. */
    private onResumed({ pieces, dice }: Snapshot['context']): void {
        this.onStarted({ type: 'started', pieces, humanSeat: this.human });
        if (dice === null) return;
        fadeShown(this.parts.dice, true);
        this.dieOwner = this.logic.snapshot!.context.turn;
        this.placeDie();
        this.parts.dice.commands.emit('show', { values: [dice] });
    }

    private onStarted({ pieces }: Emitted<'started'>): void {
        this.cancelDelays();
        this.hideBanner();
        this.parts.board.commands.emit('setPieces', boardPieces(pieces, fromSide(KINDS, this.logic.side)));
        this.parts.board.commands.emit('setMovable', []);
        this.parts.board.commands.emit('setDestinations', []);
        this.parts.buttons.commands.emit('setEnabled', { id: 'ROLL', enabled: true });
        this.parts.dice.commands.emit('hide');
        this.showThrow(false);
    }

    /** The die is thrown in the middle of the board; if there is a move to make, it goes to the player first. */
    private onRolled({ player, value, moves }: Emitted<'rolled'>): void {
        this.dieOwner = null;
        this.placeDie();
        this.showThrow(true);
        const thrown = ++this.throws;
        const later = (ms: number, fn: () => void) => this.afterDelay(ms, () => thrown === this.throws && fn());
        if (moves) {
            later(ROLL_MS, () => this.giveDie(player));
            later(ROLL_MS + GLIDE_MS, () => fadeShown(this.parts.tray, false));
        } else later(ROLL_MS, () => this.logic.snapshot?.context.turn !== player && this.showThrow(false));
        if (player === this.human && moves) this.parts.buttons.commands.emit('showOnly', []);
        this.parts.buttons.commands.emit('setEnabled', { id: 'ROLL', enabled: false });
        this.parts.dice.commands.emit('show', { values: [value], roll: true });
        if (player === this.human && !moves && value === 6) this.flash({ title: this.config.texts.again });
        this.notify('rolled', { value });
    }

    /** The box with the die in the middle of the board. */
    private showThrow(shown: boolean): void {
        fadeShown(this.parts.tray, shown);
        fadeShown(this.parts.dice, shown);
    }

    private giveDie(player: number): void {
        const { dice } = this.parts;
        const { x, y } = dice;
        const size = dice.scale.x;
        this.dieOwner = player;
        this.placeDie();
        const now = dice.scale.x;
        dice.commands.emit('glideFrom', { x: (x - dice.x) / now, y: (y - dice.y) / now, scale: size / now, ms: GLIDE_MS });
    }

    private onMoved({ move }: Emitted<'moved'>): void {
        this.walking = walkMs(move);
        const board = this.parts.board.commands;
        board.emit('setMovable', []);
        board.emit('setDestinations', []);
        board.emit('move', {
            id: pieceId(move.player, move.piece),
            path: stepsOf(move).map((progress) => fieldOf(move.player, move.piece, progress)),
            knocked: move.captures ? { id: pieceId(move.captures.player, move.captures.piece), field: fieldOf(move.captures.player, move.captures.piece, YARD) } : undefined,
        });
        if (move.captures) {
            const name = this.config.names[move.captures.player];
            this.afterDelay(this.walking, () => this.flash({ title: this.config.texts.knocked, subtitle: name }));
        }
        this.notify('moved', { mine: move.player === this.human, knocked: move.captures?.player === this.human });
    }

    private onGameOver({ winner, humanSeat }: Emitted<'gameOver'>): void {
        const t = this.config.texts;
        const win = winner === humanSeat;
        // after the last pawn has come home on the board
        this.afterDelay(this.walking, () => this.showBanner({ title: win ? t.won : `${this.config.names[winner]} ${t.lost}`, tone: win ? 'success' : 'danger' }));
        this.notify('gameOver', { win });
    }

    private bindState(): void {
        const watch = <T>(pick: (s: Snapshot) => T, apply: (value: T) => void) => this.listen(this.logic.state$.pipe(map(pick), distinctUntilChanged()), apply);
        watch((s) => s.context.empty.join(), () => showTaken(this.logic.snapshot?.context.empty ?? [], this.parts.portraits, this.parts.names));
        watch((s) => `${PHASES.find((p) => s.hasTag(p)) ?? ''}:${s.context.turn}:${s.context.dice ?? ''}`, () => this.turnChanged());
    }

    /**
     * The next player's turn is shown when the die or the pawn of the one before has stopped, so that everybody sees who
     * did what. Your own next throw comes at once.
     */
    private turnChanged(): void {
        const id = ++this.turnShown;
        const { shown, turn, dice } = this.logic.snapshot!.context;
        if (!shown || (shown.player === this.human && turn === this.human && dice === null)) return this.showTurn();
        this.afterDelay(shown.ms, () => {
            if (id === this.turnShown) this.showTurn();
        });
    }

    /** Whose turn (portrait glow, the plate text), the roll button, and your pawns that may move. */
    private showTurn(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const p = this.parts;
        const phase = PHASES.find((x) => s.hasTag(x)) ?? null;
        if (phase) this.notify('phase', phase);
        const turn = s.context.turn;
        p.portraits.forEach((portrait, seat) => portrait.commands.emit('setActive', phase !== 'over' && seat === turn));
        fadeShown(p.turn, phase !== 'over');
        p.turn.commands.emit('setText', phase === 'playerRoll' ? t.yourRoll : phase === 'playerMove' ? t.yourMove : `${this.config.names[turn]} ${t.thinks}`);
        p.turn.configure({ assets: { icon: this.pawns[turn] } });
        p.turn.alpha = phase === 'botTurn' ? 0.7 : 1;
        p.buttons.commands.emit('showOnly', phase === 'over' ? ['NEW_GAME'] : phase === 'playerRoll' ? ['ROLL'] : []);
        const moves = phase === 'playerMove' ? movesNow(s.context) : [];
        p.board.commands.emit('setMovable', moves.map((m) => pieceId(m.player, m.piece)));
        p.board.commands.emit('setDestinations', moves.map((m) => fieldOf(m.player, m.piece, m.to)));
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

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        if (this.dialog) return;
        const dialog = this.factory.dialog({ title: m.title, message, buttons: [{ label: m.newGame, value: 'new', gold: true }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }] });
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe((value) => {
            if (value === 'new') this.restart();
            if (value === 'rules') this.rulesNext = true;
        });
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

        const { place, center, inset, bottom, middle } = fitBoardColumn(size, p.board, 70, 190);
        place(p.menu, 10, 8);
        if (!placeInTopRow(size, p.title, true)) place(p.title, 200, 34);
        const seats = [bottom + 35, inset + 35, inset + 35, bottom + 35];
        seats.forEach((y, seat) => {
            const left = seat < 2;
            place(p.portraits[seat], left ? 40 : 360, y);
            place(p.names[seat], left ? 76 : 212, y - 17);
        });
        this.placeDie = () => {
            const seat = this.dieOwner;
            // at the inner corner of the portrait, away from the board
            if (seat === null) place(p.dice, 200, middle);
            else place(p.dice, seat < 2 ? 67 : 333, seats[seat] + (seat === 0 || seat === 3 ? 25 : -25));
            this.sizeDie();
        };
        this.placeDie();
        place(p.tray, 200, middle);
        center(p.turn, bottom + 79);
        center(p.buttons, bottom + 134);
        place(p.banner, 200, middle);
    }

    private sizeDie(): void {
        const { scale } = this.parts.dice;
        scale.set(scale.x * (this.dieOwner === null ? THROWN_SCALE : OWNED_SCALE));
    }

    /** Desktop: the board in the middle, two players on each side, turn and buttons on the right. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { layoutWidth: bw, layoutHeight: bh } = p.board;
        const H = Math.max(bh + 60, 560);
        const W = bw + 600;
        const { place, center } = fitFrame(size, { width: W, height: H });
        const bx = 290;
        const by = (H - bh) / 2;
        place(p.board, bx, by);
        place(p.banner, bx + bw / 2, by + bh / 2);
        place(p.menu, 14, 12);
        if (!placeInTopRow(size, p.title, true)) place(p.title, bx + bw / 2, 36);
        const left = 60;
        const right = bx + bw + 60;
        // 1 top-left, 0 (you) bottom-left, 2 top-right, 3 bottom-right – the corners of their colours
        const seats: [number, number][] = [[left, H - by - 60], [left, by + 40], [right, by + 40], [right, H - by - 60]];
        seats.forEach(([x, y], seat) => {
            place(p.portraits[seat], x, y + 17);
            place(p.names[seat], x + 36, y);
        });
        const pc = right + 110;
        this.placeDie = () => {
            const at = this.dieOwner === null ? null : seats[this.dieOwner];
            if (at) place(p.dice, at[0] + 27, at[1] + 17 + (this.dieOwner === 0 || this.dieOwner === 3 ? 25 : -25));
            else place(p.dice, bx + bw / 2, by + bh / 2);
            this.sizeDie();
        };
        this.placeDie();
        place(p.tray, bx + bw / 2, by + bh / 2);
        center(p.turn, pc, H / 2 - 10);
        center(p.buttons, pc, H / 2 + 38);
    }
}
