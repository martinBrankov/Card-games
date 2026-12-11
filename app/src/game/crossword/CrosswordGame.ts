import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { CrosswordFactory, type CrosswordComponents } from './CrosswordFactory';
import type { CrosswordLogic } from './CrosswordLogic';
import { DEFAULT_CROSSWORD_CONFIG, type CrosswordConfig } from './config';
import type { Direction, Entry } from './rules';
import type { CrosswordContext, CrosswordEmitted, CrosswordPhase } from './types';

export interface CrosswordCommands {
    restart: void;
}

export interface CrosswordOutput {
    phase: CrosswordPhase;
    typed: void;
    wordDone: void;
    won: void;
}

type Emitted<T extends CrosswordEmitted['type']> = Extract<CrosswordEmitted, { type: T }>;

const COLORS = { block: 0x2b1d12, ink: 0x2b1a0a, given: 0x1d6b45, wrong: 0xc0392b } as const;

/**
 * „Кръстословица“: the chosen square and the word through it (across or down) are lit and the word's clue is
 * shown; the letter keys write and move on along the word.
 */
export class CrosswordGame extends PuzzleGame<CrosswordConfig, CrosswordCommands, CrosswordOutput> {
    private readonly factory: CrosswordFactory;
    private logic!: CrosswordLogic;
    private selected: number | null = null;
    private dir: Direction = 'across';
    private note = '';
    private shownSize = 0;

    constructor(settings: Settings<CrosswordConfig> | undefined, host: GameHost) {
        super('Crossword', DEFAULT_CROSSWORD_CONFIG, settings, host);
        this.factory = new CrosswordFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CrosswordComponents {
        return this.parts as CrosswordComponents;
    }

    protected screen(): CrosswordComponents {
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

    private get ctx(): CrosswordContext | undefined {
        return this.logic?.snapshot?.context;
    }

    private entry(): Entry | undefined {
        const ctx = this.ctx;
        if (!ctx || this.selected === null) return undefined;
        const cell = this.selected;
        return ctx.entries.find((e) => e.dir === this.dir && e.cells.includes(cell)) ?? ctx.entries.find((e) => e.cells.includes(cell));
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('tap'), (cell) => this.choose(cell));
        this.listen(p.keys.output.on('pick'), (letter) => this.write(letter));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'ERASE') this.back();
            if (id === 'HINT') {
                const e = this.entry();
                if (e) this.logic.send({ type: 'REVEAL', cells: e.cells });
            }
            if (id === 'CHECK') this.logic.send({ type: 'CHECK' });
            if (id === 'NEXT') this.nextWord();
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends CrosswordEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.selected = null;
            this.note = '';
            this.nextWord();
        });
        on('typed', () => this.notify('typed'));
        on('wordDone', (e) => {
            p.grid.commands.emit('flash', e.cells);
            this.notify('wordDone');
        });
        on('checked', (e) => (this.note = e.wrong ? t.wrong.replace('{n}', String(e.wrong)) : t.allRight));
        on('won', (e) => {
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{time}', clock(e.time)).replace('{hints}', String(e.hints)), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** A tap: another square is chosen (keeping the way when it has a word that way); the same one turns the way. */
    private choose(cell: number): void {
        const ctx = this.ctx;
        if (!ctx || ctx.solution[cell] === null || ctx.finishedAt) return;
        const ways = ctx.entries.filter((e) => e.cells.includes(cell)).map((e) => e.dir);
        if (cell === this.selected && ways.length > 1) this.dir = this.dir === 'across' ? 'down' : 'across';
        else if (!ways.includes(this.dir)) this.dir = ways[0] ?? this.dir;
        this.selected = cell;
        this.note = '';
        this.showState();
    }

    /** A letter in the chosen square, then on to the next square of the word. */
    private write(letter: string): void {
        const ctx = this.ctx;
        const cell = this.selected;
        if (!ctx || cell === null || ctx.finishedAt) return;
        const e = this.entry();
        this.logic.send({ type: 'TYPE', cell, letter });
        if (e) {
            const k = e.cells.indexOf(cell);
            const next = e.cells.slice(k + 1).find((c) => !ctx.given.includes(c));
            if (next !== undefined) this.selected = next;
        }
        this.showState();
    }

    /** Erases the chosen square, or (when it is empty) the one before it in the word. */
    private back(): void {
        const ctx = this.ctx;
        const cell = this.selected;
        if (!ctx || cell === null) return;
        if (ctx.letters[cell] && !ctx.given.includes(cell)) {
            this.logic.send({ type: 'ERASE', cell });
            return;
        }
        const e = this.entry();
        const k = e ? e.cells.indexOf(cell) : -1;
        if (e && k > 0) {
            this.selected = e.cells[k - 1];
            this.logic.send({ type: 'ERASE', cell: this.selected });
        }
        this.showState();
    }

    /** The next word (by number) that is not written right yet, at its first open square. */
    private nextWord(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        const list = ctx.entries;
        const current = this.entry();
        const start = current ? list.indexOf(current) + 1 : 0;
        for (let k = 0; k < list.length; k++) {
            const e = list[(start + k) % list.length];
            const open = e.cells.find((c) => ctx.letters[c] !== ctx.solution[c]);
            if (open === undefined) continue;
            this.dir = e.dir;
            this.selected = open;
            break;
        }
        this.showState();
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: CrosswordPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.size !== this.shownSize) {
            this.shownSize = ctx.size;
            p.grid.commands.emit('setSize', { rows: ctx.size, cols: ctx.size, cell: this.config.cells[ctx.level] ?? 33 });
            this.relayout();
        }
        // a new crossword starts on its first word
        if (this.selected === null && phase === 'playing' && ctx.entries.length) {
            this.dir = ctx.entries[0].dir;
            this.selected = ctx.entries[0].cells[0];
        }
        const numbers = new Map<number, number>();
        for (const e of ctx.entries) numbers.set(e.cells[0], e.number);
        const wrong = new Set(ctx.wrong);
        p.grid.commands.emit(
            'setCells',
            ctx.solution.map((l, i): GridCell => {
                if (l === null) return { fill: COLORS.block };
                const color = ctx.given.includes(i) ? COLORS.given : wrong.has(i) ? COLORS.wrong : COLORS.ink;
                return { text: ctx.letters[i], color, corner: numbers.has(i) ? String(numbers.get(i)) : undefined };
            }),
        );
        const e = phase === 'playing' ? this.entry() : undefined;
        p.grid.commands.emit('setSelected', phase === 'playing' ? this.selected : null);
        p.grid.commands.emit('setHighlight', e ? e.cells.filter((c) => c !== this.selected) : []);
        p.grid.commands.emit('setInteractive', phase === 'playing');
        const clue = e ? t.clue.replace('{number}', String(e.number)).replace('{arrow}', e.dir === 'across' ? '→' : '↓').replace('{clue}', e.clue).replace('{length}', String(e.cells.length)) : t.pick;
        p.clue.commands.emit('setText', this.note ? `${clue}\n${this.note}` : clue);
        const done = ctx.entries.filter((w) => w.cells.every((c) => ctx.letters[c] === ctx.solution[c])).length;
        p.words.commands.emit('setText', `${t.words} ${done}/${ctx.entries.length}`);
        p.keys.commands.emit('setEnabled', phase === 'playing');
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['ERASE', 'HINT', 'CHECK', 'NEXT'] : ['NEW']);
        this.tick();
    }

    protected tick(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
