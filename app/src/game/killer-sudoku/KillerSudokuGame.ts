import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { KILLER_COLORS, KillerSudokuFactory, type KillerSudokuComponents } from './KillerSudokuFactory';
import type { KillerSudokuLogic } from './KillerSudokuLogic';
import { DEFAULT_KILLER_SUDOKU_CONFIG, type KillerSudokuConfig } from './config';
import { PEERS } from '../sudoku/rules';
import type { KillerContext, KillerEmitted, KillerPhase } from './types';

export interface KillerSudokuCommands {
    restart: void;
}

export interface KillerSudokuOutput {
    phase: KillerPhase;
    selected: void;
    placed: { correct: boolean };
    completed: void;
    won: { time: number };
    lost: void;
}

type Emitted<T extends KillerEmitted['type']> = Extract<KillerEmitted, { type: T }>;

const PHASES: KillerPhase[] = ['playing', 'won', 'lost'];
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * „Убийствено судоку“: a 9 × 9 sudoku whose clues are cages with their sums (almost no digits given). Tap a cell,
 * then a digit (or, with „Бележки“ on, a pencil mark); the chosen cell's cage is lit and told under the grid.
 * This class connects the parts (made by `KillerSudokuFactory`) and the logic (`KillerSudokuLogic`):
 * - grid taps → the chosen cell (kept here), its row / column / box and the same digit lit
 * - digit pad → PUT or NOTE; tools → ERASE, notes on / off, HINT, UNDO, a new game when it is over
 * - the logic's state → every cell's look (clues, your digits, wrong ones red, pencil marks), counters, buttons
 */
export class KillerSudokuGame extends PuzzleGame<KillerSudokuConfig, KillerSudokuCommands, KillerSudokuOutput> {
    private readonly factory: KillerSudokuFactory;
    private logic!: KillerSudokuLogic;
    private selected: number | null = null;
    private notesMode = false;
    /** The cages the grid shows (sent again for a new puzzle). */
    private cagesShown: unknown = null;

    constructor(settings: Settings<KillerSudokuConfig> | undefined, host: GameHost) {
        super('KillerSudoku', DEFAULT_KILLER_SUDOKU_CONFIG, settings, host);
        this.factory = new KillerSudokuFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): KillerSudokuComponents {
        return this.parts as KillerSudokuComponents;
    }

    protected screen(): KillerSudokuComponents {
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

    private phase(): KillerPhase | null {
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
        const on = <T extends KillerEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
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
        if (ctx.cages !== this.cagesShown) {
            this.cagesShown = ctx.cages;
            p.grid.commands.emit('setCages', ctx.cages.map((c) => ({ cells: c.cells, label: String(c.sum) })));
        }
        this.showCells();
    }

    private showCells(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        const p = this.p;
        p.grid.commands.emit('setCells', ctx.values.map((v, i) => this.look(ctx, v, i)));
        p.grid.commands.emit('setSelected', this.selected);
        p.grid.commands.emit('setHighlight', this.selected === null ? [] : this.lit(ctx, this.selected));
        const t = this.config.texts;
        const cage = this.selected === null ? null : ctx.cages.find((c) => c.cells.includes(this.selected as number));
        p.cage.commands.emit('setText', cage ? t.cage.replace('{sum}', String(cage.sum)).replace('{cells}', String(cage.cells.length)) : t.pick);
    }

    private look(ctx: KillerContext, value: number, cell: number): GridCell {
        const notes = value ? [] : [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => ctx.notes[cell] & (1 << d));
        if (!value) return { notes };
        const given = ctx.puzzle[cell] !== 0;
        const color = given ? KILLER_COLORS.given : value === ctx.solution[cell] ? KILLER_COLORS.mine : KILLER_COLORS.wrong;
        const same = this.selected !== null && ctx.values[this.selected] === value && this.selected !== cell;
        return { text: String(value), color, fill: same ? KILLER_COLORS.same : null };
    }

    /** The chosen cell's row, column, box and cage. */
    private lit(ctx: KillerContext, cell: number): number[] {
        const cage = ctx.cages.find((c) => c.cells.includes(cell))?.cells ?? [];
        return [...new Set([...PEERS[cell], ...cage])].filter((c) => c !== cell);
    }

    protected tick(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
