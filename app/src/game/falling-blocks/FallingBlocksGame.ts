import { readLevels, writeLevel } from '../base/GameStorage';
import type { Modal, Settings } from '../../components';
import type { GameHost, SceneSize } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { NEXT_PANEL, FallingBlocksFactory, type FallingBlocksComponents } from './FallingBlocksFactory';
import type { FallingBlocksLogic } from './FallingBlocksLogic';
import { DEFAULT_FALLING_BLOCKS_CONFIG, type FallingBlocksConfig } from './config';
import { COLOUR, cellsOf, dropDistance, shape, stepMs } from './rules';
import type { FallingBlocksEmitted, FallingBlocksPhase } from './types';

export interface FallingBlocksCommands {
    restart: void;
}

export interface FallingBlocksOutput {
    phase: FallingBlocksPhase;
    moved: void;
    locked: void;
    cleared: number;
    over: void;
}

type Emitted<T extends FallingBlocksEmitted['type']> = Extract<FallingBlocksEmitted, { type: T }>;

const BEST_KEY = 'falling-blocks.best';
/** The fall clock's resolution, ms. */
const CLOCK_MS = 40;

/** The best score per level. */

const pageHidden = () => (globalThis as { document?: { hidden?: boolean } }).document?.hidden === true;

/**
 * „Падащи блокчета“: the game's own clock sends the fall steps (paused while a dialog is open or the page is
 * hidden); slides and taps on the well (`BlockWell`) and the buttons move, turn and drop the piece.
 */
export class FallingBlocksGame extends PuzzleGame<FallingBlocksConfig, FallingBlocksCommands, FallingBlocksOutput> {
    private readonly factory: FallingBlocksFactory;
    private logic!: FallingBlocksLogic;
    private clock: ReturnType<typeof setInterval> | null = null;
    private waited = 0;
    private lastBeat = Date.now();
    private shownBoard: unknown = null;
    private shownQueue: unknown = null;

    constructor(settings: Settings<FallingBlocksConfig> | undefined, host: GameHost) {
        super('FallingBlocks', DEFAULT_FALLING_BLOCKS_CONFIG, settings, host);
        this.factory = new FallingBlocksFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FallingBlocksComponents {
        return this.parts as FallingBlocksComponents;
    }

    protected screen(): FallingBlocksComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.lastBeat = Date.now();
        this.clock = setInterval(() => this.fall(), CLOCK_MS);
    }

    protected override layout(size: SceneSize): void {
        super.layout(size);
        const { well, drop } = this.p;
        drop.scale.copyFrom(well.scale);
        // Keep the drop pad just below the next-piece preview, including its 26px title.
        drop.position.set(
            well.x + (well.layoutWidth - (NEXT_PANEL + drop.layoutWidth) / 2) * well.scale.x,
            well.y + (NEXT_PANEL + 26 + 14) * well.scale.y,
        );
    }

    protected newGame(level: string): void {
        this.waited = 0;
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        if (this.clock) clearInterval(this.clock);
        this.clock = null;
        this.logic?.destroy();
    }

    /** The clock: a fall step whenever the speed's time has passed (real time – a busy page calls it late). */
    private fall(): void {
        const now = Date.now();
        const passed = Math.min(500, now - this.lastBeat);
        this.lastBeat = now;
        const s = this.logic?.snapshot;
        if (!s || !s.hasTag('playing') || this.dialogOpen || pageHidden()) return;
        this.waited += passed;
        if (this.waited < stepMs(s.context.level, s.context.speed)) return;
        this.waited = 0;
        this.logic.send({ type: 'TICK' });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.well.output.on('tap'), () => this.logic.send({ type: 'TURN' }));
        this.listen(p.well.output.on('slide'), (dir) => this.logic.send({ type: dir === 'left' ? 'LEFT' : dir === 'right' ? 'RIGHT' : 'DROP' }));
        this.listen(p.drop.output.on('action'), () => this.logic.send({ type: 'DROP' }));
        this.listen(p.pad.output.on('action'), (id) => {
            if (id === 'LEFT') this.logic.send({ type: 'LEFT' });
            if (id === 'RIGHT') this.logic.send({ type: 'RIGHT' });
            if (id === 'TURN') this.logic.send({ type: 'TURN' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends FallingBlocksEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('moved', () => this.notify('moved'));
        on('turned', () => this.notify('moved'));
        on('locked', () => {
            this.waited = 0;
            this.notify('locked');
        });
        on('cleared', (e) => {
            p.well.commands.emit('flashRows', e.rows);
            this.notify('cleared', e.rows.length);
        });
        on('over', (e) => {
            const best = readLevels(this.host.storage, BEST_KEY)[this.level] ?? 0;
            const record = e.score > best;
            if (record) writeLevel(this.host.storage, BEST_KEY, this.level, e.score);
            const details = t.overDetails.replace('{score}', String(e.score)).replace('{lines}', String(e.lines));
            this.showBanner({ title: t.over, subtitle: details + (record && e.score > 0 ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: FallingBlocksPhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        if (ctx.board !== this.shownBoard) {
            this.shownBoard = ctx.board;
            p.well.commands.emit('setBoard', ctx.board);
        }
        if (ctx.piece) {
            const ghost = { ...ctx.piece, y: ctx.piece.y + dropDistance(ctx.board, ctx.piece) };
            p.well.commands.emit('setPiece', { cells: cellsOf(ctx.piece), colour: COLOUR[ctx.piece.kind], ghost: cellsOf(ghost) });
        } else p.well.commands.emit('setPiece', null);
        if (ctx.queue !== this.shownQueue) {
            this.shownQueue = ctx.queue;
            p.well.commands.emit('setNext', ctx.queue[0] ? { cells: shape(ctx.queue[0], 0), colour: COLOUR[ctx.queue[0]] } : null);
        }
        p.well.commands.emit('setOver', phase === 'over');
        p.well.commands.emit('setInteractive', phase === 'playing');
        p.score.commands.emit('setText', `${t.score} ${ctx.score}`);
        p.lines.commands.emit('setText', `${t.lines} ${ctx.lines}`);
        const best = Math.max(readLevels(this.host.storage, BEST_KEY)[ctx.level] ?? 0, phase === 'over' ? ctx.score : 0);
        p.status.commands.emit('setText', t.status.replace('{speed}', String(ctx.speed)).replace('{best}', String(best)));
        p.drop.visible = phase === 'playing';
        p.pad.commands.emit('showOnly', phase === 'playing' ? ['LEFT', 'TURN', 'RIGHT'] : ['NEW']);
    }
}
