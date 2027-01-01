import { LayoutMotion, PlayerScore, TextPlate, type ActionBar, type Backdrop, type Banner, type BannerMessage, type Modal, type Picture, type Settings, type SignalMap } from '../../components';
import { Game } from '../base/Game';
import type { AnyComponent, GameHost, SceneSize } from '../base/GameHost';
import { boardRoomAspect, fitBoardColumn, fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
import type { PuzzleDialogButton } from './PuzzleKit';

/** Anything placed on a puzzle screen: a component with a size. */
export type PuzzleItem = AnyComponent & { layoutWidth: number; layoutHeight: number };

/** The parts of a puzzle screen (the game's factory makes them). */
export interface PuzzleScreen {
    backdrop: Backdrop;
    /** The name: a plate with text, or the game's title picture. */
    title: TextPlate | Picture;
    menu: ActionBar;
    /** Dedicated end-of-game action for screens without a replay in their toolbar. */
    replayButton?: ActionBar;
    /** Counters in a row under the title. */
    plates: TextPlate[];
    /** The two players with their scores in that row (`PuzzleKit.players`), maybe with a counter between them: in place of `plates`. */
    players?: PuzzleItem[];
    /** The line over the counters that tells the player something, in gold as in the card games. It keeps its room while it is empty; temporary help gives it away once it has faded. */
    message?: PuzzleItem;
    /** Stacked under the counters, centred: the board first (the banner shows over it), then lines and buttons. */
    body: PuzzleItem[];
    /** With `maximizeBoard: false`: the board may still grow up to the column's width. */
    expandBoard?: boolean;
    /** The first item is the playing surface: it gets all the room the other rows leave (default).
     * `false` keeps every row at one scale – for screens whose first item is not the main surface. */
    maximizeBoard?: boolean;
    /** The playing surface when it is not the first item: the items before it stay above it (default: `body[0]`). */
    board?: PuzzleItem;
    /** A board that can change its shape fills the room left once it is as wide as the screen: called before the phone
     * column is laid out with that room's height ÷ width on screen (the board takes the shape, within its own limits),
     * and with `null` for its own shape (wide screens). */
    fitBoard?: (aspect: number | null) => void;
    /** Local viewport bounds for scenery continuing beneath the controls. */
    surround?: (bounds: { left: number; top: number; right: number; bottom: number }) => void;
    banner: Banner;
    /** Parts shown in the middle of the board, origin = their centre (dice). */
    overBoard?: AnyComponent[];
    /** Everything to put on the scene, back to front. */
    all: AnyComponent[];
}

/** Texts every puzzle has. */
export interface PuzzleTexts {
    title: string;
    menu: { title: string; newGame: string; rules: string; back: string };
    /** Shown under „Правила“. */
    rules: string;
    /** Level id → its name in the menu („Лесно“); empty = one level. */
    levels: Record<string, string>;
}

export interface PuzzleConfig {
    texts: PuzzleTexts;
    /** The level a game starts with (a key of `texts.levels`). */
    level: string;
    assetPack: string;
}

/** The phone frame is this wide; its height follows what is on it. */
const FRAME_WIDTH = 400;
/** The gold of `GoldSkin.glow`. */
const MESSAGE_COLOR = 0xffd36a;
const TOP = { menu: 8, title: 10, plates: 66, body: 122 };
const GAP = 14;
/** The row of the two players is not longer than this (tablets). */
const MAX_PLAYERS_ROW = 560;
/** After the start, rows that appear or go are animated. */
const START_SETTLE_MS = 60;

/** „1:05“ from milliseconds. */
export function clock(ms: number): string {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * What every puzzle game shares (Судоку, Миночистач, Пъзел 15, Скъпоценности, Бесеница):
 * the screen of title + menu button + counters + a column of parts (the board first), the menu dialog
 * with the levels and the rules, the banner, the chosen level and the layouts – a phone column, and
 * on wide screens the board on the left with the rest in a column on the right.
 *
 * A puzzle supplies its parts (`screen()`), connects them to its logic (`wire()`), starts it
 * (`startLogic()`), begins new games of a level (`newGame()`) and may update every second (`tick()`).
 */
export abstract class PuzzleGame<C extends PuzzleConfig, Cmd extends SignalMap & { restart: void }, Out extends SignalMap> extends Game<C, Cmd, Out> {
    protected parts!: PuzzleScreen;
    protected level: string;
    private size: SceneSize = { width: FRAME_WIDTH, height: 800 };
    private dialog: Modal | null = null;
    protected next: (() => void) | null = null;
    private timer: ReturnType<typeof setInterval> | null = null;
    /** Rows that appear / go glide into place; the board grows into the room they leave. */
    private readonly motion = new LayoutMotion();
    /** Off while the first state is set up: what is hidden at the start is simply not there. */
    private animate = false;
    private settleTimer: ReturnType<typeof setTimeout> | null = null;
    private bannerTimer: ReturnType<typeof setTimeout> | null = null;

    protected constructor(kind: string, defaults: C, settings: Settings<C> | undefined, host: GameHost) {
        super(kind, defaults, settings, host);
        this.level = this.config.level;
        this.onCommand('restart', () => {
            if (this.isRunning) this.newGame(this.level);
        });
    }

    /** The parts of this puzzle (from its factory). */
    protected abstract screen(): PuzzleScreen;
    /** Connect the parts to the logic. */
    protected abstract wire(): void;
    /** Start the logic with a first game of `level`. */
    protected abstract startLogic(level: string): void;
    /** A new game of `level` (the logic is running). */
    protected abstract newGame(level: string): void;
    /** Stop the logic. */
    protected abstract stopLogic(): void;
    /** Called every second (clocks). */
    protected tick(): void {}
    /** A dialog in the puzzle's look. */
    protected abstract makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal;

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.screen();
        const replay = this.parts.replayButton;
        if (replay) {
            replay.visible = false;
            this.parts.body.push(replay);
            this.parts.all.push(replay);
            this.listen(replay.output.on('action'), () => {
                if (this.isShown(replay) && this.isRunning && !this.dialogOpen) this.newGame(this.level);
            });
        }
        // a line of temporary help takes room only while it shows: once it has faded, the board gets it
        const { message } = this.parts;
        if (message instanceof TextPlate) message.commands.emit('setColor', MESSAGE_COLOR);
        for (const item of message ? [message, ...this.parts.body] : this.parts.body) {
            if (!(item instanceof TextPlate) || !item.helpOnly) continue;
            item.visible = item.hinting;
            this.listen(item.output.on('hint'), (on) => this.setShown(item, on, true));
        }
        this.host.scene.add(...this.parts.all);
        this.listen(this.parts.menu.output.on('action'), () => this.openMenu());
        this.useMenu(this.parts.menu, () => this.openMenu());
        this.wire();
        this.timer = setInterval(() => this.tick(), 1000);
    }

    protected run(): void {
        this.startLogic(this.level);
        this.settleTimer = setTimeout(() => (this.animate = true), START_SETTLE_MS);
    }

    protected teardown(): void {
        if (this.timer) clearInterval(this.timer);
        if (this.settleTimer) clearTimeout(this.settleTimer);
        this.keepBanner();
        this.motion.dispose();
        this.closeDialog();
        this.stopLogic();
        if (!this.parts) return;
        this.host.scene.remove(...this.parts.all);
        for (const part of this.parts.all) part.destroy({ children: true });
    }

    /** The casino layouts put the bank first and the stake or result counter next to it. */
    protected showWager(amount: number): void {
        const [bank, pot] = this.parts.plates;
        if (!bank || !pot || amount <= 0) return;
        bank.commands.emit('wager', { amount, to: pot.toGlobal({ x: 8, y: pot.layoutHeight / 2 }) });
    }

    // ---------------------------------------------------------------- banner and dialogs

    /** Shows a banner; with `ms` it goes by itself after that long, unless another one has taken its place. */
    protected showBanner(message: BannerMessage, ms = 0): void {
        this.keepBanner();
        this.parts.banner.commands.emit('show', message);
        if (ms > 0) this.bannerTimer = setTimeout(() => this.hideBanner(), ms);
    }

    protected hideBanner(): void {
        this.keepBanner();
        this.parts.banner.commands.emit('hide');
    }

    /** Forgets the end of the banner on the screen: it was for that one only. */
    private keepBanner(): void {
        if (this.bannerTimer) clearTimeout(this.bannerTimer);
        this.bannerTimer = null;
    }

    /** The menu: a new game of each level (or one „Нова игра“), the rules, back. */
    protected openMenu(message = ''): void {
        const t = this.config.texts;
        const levels = Object.entries(t.levels);
        const buttons: PuzzleDialogButton[] = levels.length
            ? levels.map(([id, name]) => ({ label: `${t.menu.newGame} · ${name}`, value: `level:${id}`, gold: id === this.level }))
            : [{ label: t.menu.newGame, value: 'new', gold: true }];
        buttons.push({ label: t.menu.rules, value: 'rules' }, { label: t.menu.back, value: 'back' });
        this.openDialog(this.makeDialog({ title: t.menu.title, message, buttons }), (value) => {
            if (value === 'new') this.newGame(this.level);
            if (value.startsWith('level:')) {
                this.level = value.slice(6);
                this.newGame(this.level);
            }
            if (value === 'rules') this.next = () => this.openMenu(t.rules);
        });
    }

    /** Shows a dialog (one at a time); `onChoice` gets the value of the button. */
    protected openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        if (this.dialog) {
            dialog.destroy({ children: true });
            return;
        }
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            // what was chosen opens only when this dialog has faded out (its `closed`)
            const next = this.next;
            this.next = null;
            next?.();
        });
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    /** A dialog (the menu, the rules) is open: a game that runs by itself waits meanwhile. */
    protected get dialogOpen(): boolean {
        return this.dialog !== null;
    }

    /** The portrait of whoever plays glows; between the turns (a move is still seen) it stays as it was. */
    protected showTurn(phase: string | null): void {
        const turn = !phase ? undefined : /^(player|choosing)/.test(phase) ? 0 : /^(bot|waiting)/.test(phase) ? 1 : /over$/i.test(phase) ? null : undefined;
        if (turn === undefined) return;
        const players = (this.parts.players ?? []).filter((item): item is PlayerScore => item instanceof PlayerScore);
        players.forEach((player, i) => player.commands.emit('setActive', i === turn));
    }

    /** The replay row shows only once a game has ended; during play its room goes to the board. */
    protected showReplay(ended: boolean, button = this.parts.replayButton): void {
        if (button) this.setShown(button, ended);
    }

    /**
     * Shows or hides a part of the screen when it is (not) needed. Hidden rows take no room, so the
     * rest is laid out again – animated: the new row rises and fades in, a leaving one fades out, and
     * everything else (the board growing or shrinking) glides to its new place. `fadesItself`: the part
     * shows and hides its content on its own (a hint line) – only its place is animated.
     */
    protected setShown(part: AnyComponent, shown: boolean, fadesItself = false): void {
        if (shown === this.motion.isShown(part)) return;
        if (!this.parts || !this.animate) {
            part.visible = shown;
            if (this.parts) this.relayout();
            return;
        }
        const change = shown ? { shown: [part] } : { hidden: [part] };
        this.motion.morph(this.movingParts(), () => this.layout(this.size), { ...change, ownAlpha: fadesItself });
    }

    /** What glides when the layout changes (the banner animates itself). */
    private movingParts(): AnyComponent[] {
        const banner = this.parts.banner;
        return this.parts.all.filter((item) => item !== banner);
    }

    /** Whether a part counts as shown (visible and not on its way out). */
    protected isShown(part: AnyComponent): boolean {
        return this.motion.isShown(part);
    }

    /** Lays the screen out again (after a part changed its size); while rows still glide, they glide on to the new places. */
    protected relayout(): void {
        if (!this.parts) return;
        if (this.motion.moving) this.motion.morph(this.movingParts(), () => this.layout(this.size));
        else this.layout(this.size);
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        // a plain layout (a resize, a part that changed its size) ends any animation first
        if (!this.motion.morphing) this.motion.settle();
        this.size = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        this.dialog?.commands.emit('setScreen', size);
        const inlineTitle = placeInTopRow(size, p.title);
        if (isWide(size)) return this.layoutWide(size, inlineTitle);
        const messageTop = inlineTitle ? 10 : TOP.plates;
        const platesTop = messageTop + (p.message?.visible ? p.message.layoutHeight + 8 : 0);
        const bodyTop = platesTop + TOP.body - TOP.plates;

        const body = p.body.filter((item) => item.visible);
        const board = p.board ?? p.body[0];
        const top = p.players ?? p.plates;
        if ((p.maximizeBoard ?? !p.expandBoard) && board && body.includes(board)) {
            const lead = body.indexOf(board);
            const rowsAbove = body.slice(0, lead);
            const controls = body.slice(lead + 1);
            const gap = 8;
            const messageHeight = p.message?.visible ? p.message.layoutHeight + gap : 0;
            const platesHeight = messageHeight + Math.max(0, ...top.map((plate) => plate.layoutHeight)) + 2 * gap;
            const above = rowsAbove.reduce((sum, item) => sum + item.layoutHeight + gap, platesHeight);
            const below = controls.reduce((sum, item) => sum + item.layoutHeight + gap, gap);
            p.fitBoard?.(boardRoomAspect(size, above, below));
            const { place, center, bottom, middle, inset } = fitBoardColumn(size, board, above, below);
            if (p.surround) {
                const { x, y, scale } = board;
                p.surround({ left: -x / scale.x, top: -(y + (size.topInset ?? 0)) / scale.y, right: (size.width - x) / scale.x, bottom: (size.height - y) / scale.y });
            }
            place(p.menu, 10, TOP.menu);
            if (!inlineTitle) center(p.title, TOP.title);
            if (p.message?.visible) center(p.message, inset + gap);
            this.stretchPlayers(size.width / p.menu.scale.x);
            let x = (FRAME_WIDTH - top.reduce((w, plate) => w + plate.layoutWidth + gap, -gap)) / 2;
            for (const plate of top) {
                place(plate, x, inset + gap + messageHeight + (p.players ? (platesHeight - messageHeight - 2 * gap - plate.layoutHeight) / 2 : 0));
                x += plate.layoutWidth + gap;
            }
            let y = inset + platesHeight;
            for (const item of rowsAbove) {
                center(item, y);
                y += item.layoutHeight + gap;
            }
            y = bottom + gap;
            for (const item of controls) {
                center(item, y);
                y += item.layoutHeight + gap;
            }
            for (const part of [p.banner, ...(p.overBoard ?? [])]) place(part, FRAME_WIDTH / 2, middle);
            return;
        }
        p.fitBoard?.(null);
        const height = body.reduce((y, item) => y + item.layoutHeight + GAP, bodyTop) + 6;
        const boardScale = p.expandBoard && body[0] ? Math.max(1, Math.min(
            (FRAME_WIDTH - 4) / body[0].layoutWidth,
            1 + (size.height * FRAME_WIDTH / size.width - height) / body[0].layoutHeight
        )) : 1;
        const extra = (body[0]?.layoutHeight ?? 0) * (boardScale - 1);
        const { place, center } = fitFrame(size, { width: FRAME_WIDTH, height: Math.max(height + extra, 640) });
        place(p.menu, 10, TOP.menu);
        if (!inlineTitle) center(p.title, FRAME_WIDTH / 2, TOP.title);
        if (p.message?.visible) center(p.message, FRAME_WIDTH / 2, messageTop);
        this.stretchPlayers(size.width / p.menu.scale.x);
        const platesWidth = top.reduce((w, plate) => w + plate.layoutWidth, 0) + (top.length - 1) * 8;
        let x = (FRAME_WIDTH - platesWidth) / 2;
        for (const plate of top) {
            place(plate, x, platesTop);
            x += plate.layoutWidth + 8;
        }
        let y = bodyTop;
        for (const item of body) {
            if (item === body[0] && boardScale > 1) {
                place(item, (FRAME_WIDTH - item.layoutWidth * boardScale) / 2, y);
                item.scale.set(item.scale.x * boardScale);
                y += extra;
            } else center(item, FRAME_WIDTH / 2, y);
            y += item.layoutHeight + GAP;
        }
        const first = body[0];
        // the banner's origin is its centre (and so are the parts over the board)
        if (first) for (const part of [p.banner, ...(p.overBoard ?? [])]) place(part, FRAME_WIDTH / 2, bodyTop + (first.layoutHeight + extra) / 2);
    }

    /** The two players share the row from edge to edge of the screen (`room`, in the frame's units), equally long. */
    protected stretchPlayers(room: number): void {
        const items = this.parts.players ?? [];
        const players = items.filter((item): item is PlayerScore => item instanceof PlayerScore);
        if (!players.length) return;
        const between = items.reduce((sum, item) => sum + (item instanceof PlayerScore ? 0 : item.layoutWidth), 0);
        const width = Math.floor((Math.min(room, MAX_PLAYERS_ROW) - 8 * items.length - between) / players.length);
        for (const player of players) player.commands.emit('setWidth', width);
    }

    /** Desktop: the board on the left; title, counters and the other parts in a column on the right. */
    private layoutWide(size: SceneSize, inlineTitle: boolean): void {
        const p = this.parts;
        p.fitBoard?.(null);
        const shown = p.body.filter((item) => item.visible);
        const board = p.board && shown.includes(p.board) ? p.board : shown[0];
        const rest = shown.filter((item) => item !== board);
        const bw = board?.layoutWidth ?? 0;
        const bh = board?.layoutHeight ?? 0;
        const column = 400;
        const restHeight = rest.reduce((h, item) => h + item.layoutHeight + GAP, 0);
        const titleHeight = inlineTitle ? 0 : 70;
        const top = p.players ?? p.plates;
        const step = p.players ? Math.max(...top.map((item) => item.layoutHeight)) + 8 : 48;
        const messageHeight = p.message?.visible ? p.message.layoutHeight + GAP : 0;
        const columnHeight = titleHeight + messageHeight + top.length * step + 16 + restHeight;
        const H = Math.max(bh + 60, columnHeight + 40, 520);
        const { place, center } = fitFrame(size, { width: bw + 60 + column, height: H });
        if (board) place(board, 30, (H - bh) / 2);
        for (const part of [p.banner, ...(p.overBoard ?? [])]) place(part, 30 + bw / 2, (H - bh) / 2 + bh / 2);
        const cx = bw + 60 + column / 2;
        let y = (H - columnHeight) / 2;
        place(p.menu, bw + 60, y);
        if (!inlineTitle) center(p.title, cx + 20, y + 2);
        y += titleHeight;
        if (p.message?.visible) center(p.message, cx, y);
        y += messageHeight;
        for (const plate of top) {
            center(plate, cx, y);
            y += step;
        }
        y += 16;
        for (const item of rest) {
            center(item, cx, y);
            y += item.layoutHeight + GAP;
        }
    }
}
