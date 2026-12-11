import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { WordSearchFactory, type WordSearchComponents } from './WordSearchFactory';
import type { WordSearchLogic } from './WordSearchLogic';
import { DEFAULT_WORD_SEARCH_CONFIG, type WordSearchConfig } from './config';
import { lineCells } from './rules';
import type { WordSearchEmitted, WordSearchPhase } from './types';

export interface WordSearchCommands {
    restart: void;
}

export interface WordSearchOutput {
    phase: WordSearchPhase;
    found: void;
    missed: void;
    won: void;
}

type Emitted<T extends WordSearchEmitted['type']> = Extract<WordSearchEmitted, { type: T }>;

/**
 * „Търсене на думи“: a finger slides over the letters (`CellGrid` sweep / swipe) – the line is lit as it goes
 * and checked when lifted; a tap on the first letter, then on the last, does the same. Found words keep their
 * colour; the list under the grid ticks them.
 */
export class WordSearchGame extends PuzzleGame<WordSearchConfig, WordSearchCommands, WordSearchOutput> {
    private readonly factory: WordSearchFactory;
    private logic!: WordSearchLogic;
    /** The first letter of a two-tap line. */
    private lineStart: number | null = null;
    private sweep: number[] = [];
    private message = '';
    private shownSize = 0;

    constructor(settings: Settings<WordSearchConfig> | undefined, host: GameHost) {
        super('WordSearch', DEFAULT_WORD_SEARCH_CONFIG, settings, host);
        this.factory = new WordSearchFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): WordSearchComponents {
        return this.parts as WordSearchComponents;
    }

    protected screen(): WordSearchComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level, themes: this.config.themes });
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
        this.listen(p.grid.output.on('sweep'), ({ from, to }) => {
            this.lineStart = null;
            const ctx = this.logic.snapshot?.context;
            this.sweep = ctx ? lineCells(ctx.size, from, to) ?? [] : [];
            this.message = ctx ? t.marking.replace('{letters}', this.sweep.map((c) => ctx.letters[c]).join('')) : '';
            this.showState();
        });
        this.listen(p.grid.output.on('swipe'), ({ from, to }) => this.pick(from, to));
        this.listen(p.grid.output.on('tap'), (cell) => {
            if (this.lineStart === null || this.lineStart === cell) {
                this.lineStart = this.lineStart === cell ? null : cell;
                this.showState();
                return;
            }
            const from = this.lineStart;
            this.lineStart = null;
            this.pick(from, cell);
        });
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends WordSearchEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.lineStart = null;
            this.sweep = [];
            this.message = '';
        });
        on('found', (e) => {
            this.message = t.foundWord.replace('{word}', e.word);
            p.grid.commands.emit('flash', e.cells);
            this.notify('found');
        });
        on('missed', () => {
            this.message = t.missed;
            this.notify('missed');
        });
        on('hinted', (e) => {
            this.message = t.hinted;
            p.grid.commands.emit('flash', [e.cell]);
            this.lineStart = null;
            p.grid.commands.emit('setSelected', e.cell);
        });
        on('won', (e) => {
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{time}', clock(e.time)), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private pick(from: number, to: number): void {
        this.sweep = [];
        this.logic.send({ type: 'PICK', from, to });
        this.showState();
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: WordSearchPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.size !== this.shownSize) {
            this.shownSize = ctx.size;
            p.grid.commands.emit('setSize', { rows: ctx.size, cols: ctx.size, cell: this.config.cells[ctx.level] ?? 36 });
            this.relayout();
        }
        const fill = new Array<number | null>(ctx.letters.length).fill(null);
        ctx.found.forEach((index, k) => {
            for (const c of ctx.words[index].cells) fill[c] = this.config.marks[k % this.config.marks.length];
        });
        p.grid.commands.emit('setCells', ctx.letters.map((letter, i): GridCell => ({ text: letter, fill: fill[i] })));
        p.grid.commands.emit('setHighlight', this.sweep);
        p.grid.commands.emit('setSelected', this.lineStart);
        p.grid.commands.emit('setInteractive', phase === 'playing');
        p.theme.commands.emit('setText', t.theme.replace('{theme}', ctx.theme.toUpperCase()));
        p.count.commands.emit('setText', `${t.found} ${ctx.found.length}/${ctx.words.length}`);
        p.list.commands.emit('setText', ctx.words.map((w, i) => (ctx.found.includes(i) ? `✓${w.word}` : w.word)).join('  ·  '));
        p.status.commands.emit('setText', this.message || t.start);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'NEW'] : ['NEW']);
    }
}
