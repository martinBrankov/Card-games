import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { SUDOKU_COLORS, SudokuFactory, type SudokuComponents } from './SudokuFactory';
import type { SudokuLogic } from './SudokuLogic';
import { DEFAULT_SUDOKU_CONFIG, type SudokuConfig } from './config';
import { PEERS } from './rules';
import type { SudokuContext, SudokuEmitted, SudokuPhase } from './types';

export interface SudokuCommands {
    restart: void;
}

export interface SudokuOutput {
    phase: SudokuPhase;
    selected: void;
    placed: { correct: boolean };
    completed: void;
    won: { time: number };
    lost: void;
}

type Emitted<T extends SudokuEmitted['type']> = Extract<SudokuEmitted, { type: T }>;

const PHASES: SudokuPhase[] = ['playing', 'won', 'lost'];
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * „Судоку“: a 9 × 9 grid with a unique solution. Tap a cell, then a digit (or, with „Бележки“ on, a pencil mark).
 * This class connects the parts (made by `SudokuFactory`) and the logic (`SudokuLogic`):
 * - grid taps → the chosen cell (kept here), its row / column / box and the same digit lit
 * - digit pad → PUT or NOTE; tools → ERASE, notes on / off, HINT, UNDO, a new game when it is over
 * - the logic's state → every cell's look (clues, your digits, wrong ones red, pencil marks), counters, buttons
 */
export class SudokuGame extends PuzzleGame<SudokuConfig, SudokuCommands, SudokuOutput> {
    private readonly factory: SudokuFactory;
    private logic!: SudokuLogic;
    private selected: number | null = null;
    private notesMode = false;

    constructor(settings: Settings<SudokuConfig> | undefined, host: GameHost) {
        super('Sudoku', DEFAULT_SUDOKU_CONFIG, settings, host);
        this.factory = new SudokuFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SudokuComponents {
        return this.parts as SudokuComponents;
    }

    protected screen(): SudokuComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level, maxMistakes: this.config.maxMistakes });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private phase(): SudokuPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    // ---------------------------------------------------------------- wiring

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('tap'), (cell) => this.choose(cell));
        this.listen(p.digits.output.on('action'), (id) => this.digit(Number(id)));
        this.listen(p.tools.output.on('action'), (id) => this.tool(id));
        const on = <T extends SudokuEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.notesMode = false;
            this.choose(null);
        });
        on('placed', (e) => this.notify('placed', { correct: e.correct }));
        on('mistake', () => p.grid.commands.emit('shake'));
        on('completed', (e) => {
            p.grid.commands.emit('flash', e.cells);
            this.notify('completed');
        });
        on('won', (e) => {
            const t = this.config.texts;
            this.choose(null);
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{time}', clock(e.time)).replace('{mistakes}', String(e.mistakes)), tone: 'success' });
            this.notify('won', { time: e.time });
        });
        on('lost', () => {
            const t = this.config.texts;
            this.choose(null);
            this.showBanner({ title: t.lost, subtitle: t.lostDetails, tone: 'danger' });
            this.notify('lost');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private choose(cell: number | null): void {
        if (cell !== null && this.phase() !== 'playing') return;
        this.selected = cell;
        if (cell !== null) this.notify('selected');
        this.showCells();
    }

    private digit(digit: number): void {
        if (this.selected === null || this.phase() !== 'playing') return;
        this.logic.send(this.notesMode ? { type: 'NOTE', cell: this.selected, digit } : { type: 'PUT', cell: this.selected, digit });
    }

    private tool(id: string): void {
        const t = this.config.texts;
        if (id === 'NEW') return this.newGame(this.level);
        if (this.phase() !== 'playing') return;
        if (id === 'ERASE' && this.selected !== null) this.logic.send({ type: 'ERASE', cell: this.selected });
        if (id === 'HINT') this.logic.send({ type: 'HINT', cell: this.selected });
        if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
        if (id === 'NOTES') {
            this.notesMode = !this.notesMode;
            this.p.tools.commands.emit('setLabel', { id: 'NOTES', label: this.notesMode ? t.notesOn : t.notes });
        }
    }

    // ---------------------------------------------------------------- state → parts

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        const t = this.config.texts;
        const p = this.p;
        p.mistakes.commands.emit('setText', `${t.mistakes} ${ctx.mistakes}${ctx.maxMistakes ? ` / ${ctx.maxMistakes}` : ''}`);
        this.tick();
        // a digit that is complete on the board cannot be used any more
        for (const d of DIGITS) p.digits.commands.emit('setEnabled', { id: d, enabled: phase === 'playing' && ctx.values.filter((v, i) => v === Number(d) && v === ctx.solution[i]).length < 9 });
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['ERASE', 'NOTES', 'HINT', 'UNDO'] : ['NEW']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.grid.commands.emit('setInteractive', phase === 'playing');
        this.showCells();
    }

    private showCells(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        const p = this.p;
        p.grid.commands.emit('setCells', ctx.values.map((v, i) => this.look(ctx, v, i)));
        p.grid.commands.emit('setSelected', this.selected);
        p.grid.commands.emit('setHighlight', this.selected === null ? [] : this.lit(ctx, this.selected));
    }

    private look(ctx: SudokuContext, value: number, cell: number): GridCell {
        const notes = value ? [] : [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => ctx.notes[cell] & (1 << d));
        if (!value) return { notes };
        const given = ctx.puzzle[cell] !== 0;
        const color = given ? SUDOKU_COLORS.given : value === ctx.solution[cell] ? SUDOKU_COLORS.mine : SUDOKU_COLORS.wrong;
        const same = this.selected !== null && ctx.values[this.selected] === value && this.selected !== cell;
        return { text: String(value), color, fill: same ? SUDOKU_COLORS.same : null };
    }

    /** The chosen cell's row, column and box. */
    private lit(_ctx: SudokuContext, cell: number): number[] {
        return PEERS[cell];
    }

    protected tick(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
