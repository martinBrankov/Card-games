import type { ActionBar, Backdrop, Banner, BannerMessage, Modal, Picture, Settings, SignalMap, TextPlate } from '../../components';
import { Game } from '../base/Game';
import type { AnyComponent, GameHost, SceneSize } from '../base/GameHost';
import { fitBoardColumn, fitFrame, isWide, placeInTopRow } from '../base/FrameLayout';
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
    /** Stacked under the counters, centred: the board first (the banner shows over it), then lines and buttons. */
    body: PuzzleItem[];
    expandBoard?: boolean;
    /** Table games use the first item as the main playing surface. */
    maximizeBoard?: boolean;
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
const TOP = { menu: 8, title: 10, plates: 66, body: 122 };
const GAP = 14;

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
    private next: (() => void) | null = null;
    private timer: ReturnType<typeof setInterval> | null = null;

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
                if (replay.visible && this.isRunning && !this.dialogOpen) this.newGame(this.level);
            });
        }
        this.host.scene.add(...this.parts.all);
        this.listen(this.parts.menu.output.on('action'), () => this.openMenu());
        this.wire();
        this.timer = setInterval(() => this.tick(), 1000);
    }

    protected run(): void {
        this.startLogic(this.level);
    }

    protected teardown(): void {
        if (this.timer) clearInterval(this.timer);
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

    protected showBanner(message: BannerMessage): void {
        this.parts.banner.commands.emit('show', message);
    }

    protected hideBanner(): void {
        this.parts.banner.commands.emit('hide');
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

    /** Hidden rows are omitted from layout, so position them again on phase changes. */
    protected showReplay(ended: boolean, button = this.parts.replayButton): void {
        if (!button || button.visible === ended) return;
        button.visible = ended;
        this.relayout();
    }

    /** Lays the screen out again (after a part changed its size). */
    protected relayout(): void {
        if (this.parts) this.layout(this.size);
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        this.dialog?.commands.emit('setScreen', size);
        const inlineTitle = placeInTopRow(size, p.title);
        if (isWide(size)) return this.layoutWide(size, inlineTitle);
        const platesTop = inlineTitle ? 10 : TOP.plates;
        const bodyTop = platesTop + TOP.body - TOP.plates;

        const body = p.body.filter((item) => item.visible);
        if (p.maximizeBoard && body.length && body[0] === p.body[0]) {
            const [board, ...controls] = body;
            const gap = 8;
            const above = Math.max(0, ...p.plates.map((plate) => plate.layoutHeight)) + 2 * gap;
            const below = controls.reduce((sum, item) => sum + item.layoutHeight + gap, gap);
            const { place, center, bottom, middle, inset } = fitBoardColumn(size, board, above, below);
            if (p.surround) {
                const { x, y, scale } = board;
                p.surround({ left: -x / scale.x, top: -(y + (size.topInset ?? 0)) / scale.y, right: (size.width - x) / scale.x, bottom: (size.height - y) / scale.y });
            }
            place(p.menu, 10, TOP.menu);
            if (!inlineTitle) center(p.title, TOP.title);
            let x = (FRAME_WIDTH - p.plates.reduce((w, plate) => w + plate.layoutWidth + gap, -gap)) / 2;
            for (const plate of p.plates) {
                place(plate, x, inset + gap);
                x += plate.layoutWidth + gap;
            }
            let y = bottom + gap;
            for (const item of controls) {
                center(item, y);
                y += item.layoutHeight + gap;
            }
            for (const part of [p.banner, ...(p.overBoard ?? [])]) place(part, FRAME_WIDTH / 2, middle);
            return;
        }
        const height = body.reduce((y, item) => y + item.layoutHeight + GAP, bodyTop) + 6;
        const boardScale = p.expandBoard && body[0] ? Math.max(1, Math.min(
            (FRAME_WIDTH - 4) / body[0].layoutWidth,
            1 + (size.height * FRAME_WIDTH / size.width - height) / body[0].layoutHeight
        )) : 1;
        const extra = (body[0]?.layoutHeight ?? 0) * (boardScale - 1);
        const { place, center } = fitFrame(size, { width: FRAME_WIDTH, height: Math.max(height + extra, 640) });
        place(p.menu, 10, TOP.menu);
        if (!inlineTitle) center(p.title, FRAME_WIDTH / 2, TOP.title);
        const platesWidth = p.plates.reduce((w, plate) => w + plate.layoutWidth, 0) + (p.plates.length - 1) * 8;
        let x = (FRAME_WIDTH - platesWidth) / 2;
        for (const plate of p.plates) {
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
        const board = body[0];
        // the banner's origin is its centre (and so are the parts over the board)
        if (board) for (const part of [p.banner, ...(p.overBoard ?? [])]) place(part, FRAME_WIDTH / 2, bodyTop + (board.layoutHeight + extra) / 2);
    }

    /** Desktop: the board on the left; title, counters and the other parts in a column on the right. */
    private layoutWide(size: SceneSize, inlineTitle: boolean): void {
        const p = this.parts;
        const [board, ...rest] = p.body.filter((item) => item.visible);
        const bw = board?.layoutWidth ?? 0;
        const bh = board?.layoutHeight ?? 0;
        const column = 400;
        const restHeight = rest.reduce((h, item) => h + item.layoutHeight + GAP, 0);
        const titleHeight = inlineTitle ? 0 : 70;
        const columnHeight = titleHeight + p.plates.length * 48 + 16 + restHeight;
        const H = Math.max(bh + 60, columnHeight + 40, 520);
        const { place, center } = fitFrame(size, { width: bw + 60 + column, height: H });
        if (board) place(board, 30, (H - bh) / 2);
        for (const part of [p.banner, ...(p.overBoard ?? [])]) place(part, 30 + bw / 2, (H - bh) / 2 + bh / 2);
        const cx = bw + 60 + column / 2;
        let y = (H - columnHeight) / 2;
        place(p.menu, bw + 60, y);
        if (!inlineTitle) center(p.title, cx + 20, y + 2);
        y += titleHeight;
        for (const plate of p.plates) {
            center(plate, cx, y);
            y += 48;
        }
        y += 16;
        for (const item of rest) {
            center(item, cx, y);
            y += item.layoutHeight + GAP;
        }
    }
}
