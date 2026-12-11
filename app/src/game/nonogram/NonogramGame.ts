import type { Modal, NonogramMark, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { NonogramFactory, type NonogramComponents } from './NonogramFactory';
import type { NonogramLogic } from './NonogramLogic';
import { DEFAULT_NONOGRAM_CONFIG, type NonogramConfig } from './config';
import { doneLines } from './moves';
import type { NonogramContext, NonogramEmitted, NonogramPhase } from './types';

export interface NonogramCommands {
    restart: void;
}

export interface NonogramOutput {
    phase: NonogramPhase;
    marked: void;
    won: void;
}

type Emitted<T extends NonogramEmitted['type']> = Extract<NonogramEmitted, { type: T }>;

/**
 * „Японски кръстословици“: a tap marks a square in the chosen mode (fill / cross out; again – clear it); a slide
 * along a row or column does the same to every square on it that looked like the first. Lines that match their
 * numbers dim; the picture done is the win.
 */
export class NonogramGame extends PuzzleGame<NonogramConfig, NonogramCommands, NonogramOutput> {
    private readonly factory: NonogramFactory;
    private logic!: NonogramLogic;
    private mode: 'fill' | 'cross' = 'fill';
    private shownPuzzle: unknown = null;
    private shownSize = 0;

    constructor(settings: Settings<NonogramConfig> | undefined, host: GameHost) {
        super('Nonogram', DEFAULT_NONOGRAM_CONFIG, settings, host);
        this.factory = new NonogramFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): NonogramComponents {
        return this.parts as NonogramComponents;
    }

    protected screen(): NonogramComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('tap'), (cell) => this.markLine([cell]));
        this.listen(p.board.output.on('sweep'), ({ from, to }) => p.board.commands.emit('setPreview', this.line(from, to)));
        this.listen(p.board.output.on('stroke'), ({ from, to }) => {
            p.board.commands.emit('setPreview', []);
            this.markLine(this.line(from, to));
        });
        this.listen(p.modes.output.on('action'), (id) => {
            this.mode = id === 'CROSS' ? 'cross' : 'fill';
            this.showModes();
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends NonogramEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('marked', () => this.notify('marked'));
        on('won', (e) => {
            this.showBanner({ title: t.won, subtitle: e.name ? t.wonPicture.replace('{name}', e.name).replace('{time}', clock(e.time)) : t.wonPattern.replace('{time}', clock(e.time)), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
        this.showModes();
    }

    /** The squares from one to another along their row or column. */
    private line(from: number, to: number): number[] {
        const n = this.logic.snapshot?.context.size ?? 1;
        const [r0, c0, r1, c1] = [Math.floor(from / n), from % n, Math.floor(to / n), to % n];
        if (r0 === r1) return Array.from({ length: Math.abs(c1 - c0) + 1 }, (_, k) => r0 * n + Math.min(c0, c1) + k);
        if (c0 === c1) return Array.from({ length: Math.abs(r1 - r0) + 1 }, (_, k) => (Math.min(r0, r1) + k) * n + c0);
        return [from];
    }

    /** The mode's mark – or clearing, when the first square has it already – on the squares that look like the first. */
    private markLine(cells: number[]): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || ctx.finishedAt || !cells.length) return;
        const want: NonogramMark = this.mode === 'fill' ? 1 : 2;
        const first = ctx.marks[cells[0]];
        const value: NonogramMark = first === want ? 0 : want;
        this.logic.send({ type: 'MARK', cells: cells.filter((c) => ctx.marks[c] === first), mark: value });
    }

    private showModes(): void {
        const t = this.config.texts;
        this.p.modes.commands.emit('setLabel', { id: 'FILL', label: this.mode === 'fill' ? `✓ ${t.fill}` : t.fill });
        this.p.modes.commands.emit('setLabel', { id: 'CROSS', label: this.mode === 'cross' ? `✓ ${t.cross}` : t.cross });
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx: NonogramContext = s.context;
        const p = this.p;
        const phase: NonogramPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (this.shownPuzzle !== ctx.rows) {
            const changedSize = ctx.size !== this.shownSize;
            this.shownPuzzle = ctx.rows;
            this.shownSize = ctx.size;
            if (changedSize) {
                p.board.commands.emit('setSize', this.factory.measures(ctx.level));
                this.relayout();
            }
            p.board.commands.emit('setClues', { rows: ctx.rows, cols: ctx.cols });
        }
        p.board.commands.emit('setMarks', ctx.marks);
        p.board.commands.emit('setDone', doneLines(ctx));
        p.board.commands.emit('setInteractive', phase === 'playing');
        p.size.commands.emit('setText', `${ctx.size} × ${ctx.size}`);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'UNDO', 'NEW'] : ['NEW']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.modes.commands.emit('showOnly', phase === 'playing' ? ['FILL', 'CROSS'] : []);
        this.tick();
    }

    protected tick(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
