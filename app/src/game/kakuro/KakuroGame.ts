import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { KAKURO_COLORS, KakuroFactory, type KakuroComponents } from './KakuroFactory';
import type { KakuroLogic } from './KakuroLogic';
import { DEFAULT_KAKURO_CONFIG, type KakuroConfig } from './config';
import { peersOf } from './moves';
import type { KakuroContext, KakuroEmitted, KakuroPhase } from './types';

export interface KakuroCommands {
    restart: void;
}

export interface KakuroOutput {
    phase: KakuroPhase;
    selected: void;
    placed: { correct: boolean };
    completed: void;
    won: { time: number };
    lost: void;
}

type Emitted<T extends KakuroEmitted['type']> = Extract<KakuroEmitted, { type: T }>;

const PHASES: KakuroPhase[] = ['playing', 'won', 'lost'];

/**
 * „Какуро“: a cross-sum grid (`CellGrid` with clue cells). Tap a white cell, then a digit (or, with „Бележки“
 * on, a pencil mark); the cell's two runs are lit and told under the grid. The grid takes the level's size.
 */
export class KakuroGame extends PuzzleGame<KakuroConfig, KakuroCommands, KakuroOutput> {
    private readonly factory: KakuroFactory;
    private logic!: KakuroLogic;
    private selected: number | null = null;
    private notesMode = false;
    private shownSize = 0;

    constructor(settings: Settings<KakuroConfig> | undefined, host: GameHost) {
        super('Kakuro', DEFAULT_KAKURO_CONFIG, settings, host);
        this.factory = new KakuroFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): KakuroComponents {
        return this.parts as KakuroComponents;
    }

    protected screen(): KakuroComponents {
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

    private phase(): KakuroPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('tap'), (cell) => this.choose(cell));
        this.listen(p.digits.output.on('action'), (id) => this.digit(Number(id)));
        this.listen(p.tools.output.on('action'), (id) => this.tool(id));
        const on = <T extends KakuroEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.notesMode = false;
            this.p.tools.commands.emit('setLabel', { id: 'NOTES', label: this.config.texts.notes });
            this.selected = null;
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
        const ctx = this.logic.snapshot?.context;
        if (cell !== null && (this.phase() !== 'playing' || !ctx || ctx.blocks[cell])) return;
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

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        const t = this.config.texts;
        const p = this.p;
        // another level, another size
        if (ctx.size !== this.shownSize) {
            this.shownSize = ctx.size;
            p.grid.commands.emit('setSize', { rows: ctx.size, cols: ctx.size, cell: this.config.cells[ctx.level] ?? 44 });
            this.relayout();
        }
        p.mistakes.commands.emit('setText', `${t.mistakes} ${ctx.mistakes}${ctx.maxMistakes ? ` / ${ctx.maxMistakes}` : ''}`);
        this.tick();
        for (let d = 1; d <= 9; d++) p.digits.commands.emit('setEnabled', { id: String(d), enabled: phase === 'playing' });
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['ERASE', 'NOTES', 'HINT', 'UNDO'] : ['NEW']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.grid.commands.emit('setInteractive', phase === 'playing');
        this.showCells();
    }

    private showCells(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        const p = this.p;
        const t = this.config.texts;
        p.grid.commands.emit('setCells', ctx.values.map((v, i) => this.look(ctx, v, i)));
        p.grid.commands.emit('setSelected', this.selected);
        p.grid.commands.emit('setHighlight', this.selected === null ? [] : peersOf(ctx, this.selected));
        const runs = this.selected === null ? [] : ctx.runs.filter((r) => r.cells.includes(this.selected as number));
        const text = runs
            .sort((a) => (a.dir === 'across' ? -1 : 1))
            .map((r) => (r.dir === 'across' ? t.across : t.down).replace('{sum}', String(r.sum)).replace('{cells}', String(r.cells.length)))
            .join('   ·   ');
        p.runs.commands.emit('setText', text || t.pick);
    }

    /** A clue cell with the sums of the runs it starts, or a white cell's digit / pencil marks. */
    private look(ctx: KakuroContext, value: number, cell: number): GridCell {
        if (ctx.blocks[cell]) {
            const across = ctx.runs.find((r) => r.clue === cell && r.dir === 'across')?.sum ?? null;
            const down = ctx.runs.find((r) => r.clue === cell && r.dir === 'down')?.sum ?? null;
            return { clue: { across, down } };
        }
        const notes = value ? [] : [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => ctx.notes[cell] & (1 << d));
        if (!value) return { notes };
        const given = ctx.givens[cell] !== 0;
        const color = given ? KAKURO_COLORS.given : value === ctx.solution[cell] ? KAKURO_COLORS.mine : KAKURO_COLORS.wrong;
        return { text: String(value), color };
    }

    protected tick(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
