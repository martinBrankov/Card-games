import type { GridCell, LetterState, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { FiveLettersFactory, type FiveLettersComponents } from './FiveLettersFactory';
import type { FiveLettersLogic } from './FiveLettersLogic';
import { DEFAULT_FIVE_LETTERS_CONFIG, type FiveLettersConfig } from './config';
import { LENGTH, keyStates } from './rules';
import type { FiveLettersEmitted, FiveLettersPhase } from './types';

export interface FiveLettersCommands {
    restart: void;
}

export interface FiveLettersOutput {
    phase: FiveLettersPhase;
    typed: void;
    guessed: { hits: number };
    denied: void;
    over: { won: boolean };
}

type Emitted<T extends FiveLettersEmitted['type']> = Extract<FiveLettersEmitted, { type: T }>;

const STREAK_KEY = 'five-letters.streak';

function loadStreak(): number {
    try {
        return Number(globalThis.localStorage?.getItem(STREAK_KEY) ?? 0) || 0;
    } catch {
        return 0;
    }
}

function saveStreak(n: number): void {
    try {
        globalThis.localStorage?.setItem(STREAK_KEY, String(n));
    } catch {
        // no storage
    }
}

/**
 * „Дума от 5 букви“: a row per try (`CellGrid`), the typed row light, the marked rows gold / teal / dark; the
 * letter keys take the best mark each letter has had. A word not in the list goes in on a second „Провери“.
 */
export class FiveLettersGame extends PuzzleGame<FiveLettersConfig, FiveLettersCommands, FiveLettersOutput> {
    private readonly factory: FiveLettersFactory;
    private logic!: FiveLettersLogic;
    private message = '';
    /** A word refused as unknown: the same word again goes in. */
    private insisted: string | null = null;
    private shownTries = 0;

    constructor(settings: Settings<FiveLettersConfig> | undefined, host: GameHost) {
        super('FiveLetters', DEFAULT_FIVE_LETTERS_CONFIG, settings, host);
        this.factory = new FiveLettersFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FiveLettersComponents {
        return this.parts as FiveLettersComponents;
    }

    protected screen(): FiveLettersComponents {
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
        this.listen(p.keys.output.on('pick'), (letter) => this.logic.send({ type: 'KEY', letter }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'ERASE') this.logic.send({ type: 'BACK' });
            if (id === 'GUESS') {
                const entry = this.logic.snapshot?.context.entry ?? '';
                this.logic.send({ type: 'GUESS', force: this.insisted === entry });
            }
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends FiveLettersEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.message = '';
            this.insisted = null;
        });
        on('typed', () => {
            this.message = '';
            this.insisted = null;
            this.notify('typed');
        });
        on('guessed', (e) => {
            this.message = '';
            this.insisted = null;
            p.grid.commands.emit('flash', Array.from({ length: LENGTH }, (_, i) => e.row * LENGTH + i));
            this.notify('guessed', { hits: e.marks.filter((m) => m === 'hit').length });
        });
        on('denied', (e) => {
            if (e.reason === 'unknown') {
                this.insisted = e.word;
                this.message = t.unknown.replace('{word}', e.word);
            } else this.message = t.short;
            p.grid.commands.emit('shake');
            this.notify('denied');
        });
        on('over', (e) => {
            const streak = e.result === 'won' ? loadStreak() + 1 : 0;
            saveStreak(streak);
            this.showBanner(e.result === 'won' ? { title: t.won, subtitle: t.wonDetails.replace('{tries}', String(e.tries)), tone: 'success' } : { title: t.lost, subtitle: t.lostDetails.replace('{word}', e.secret), tone: 'danger' });
            this.notify('over', { won: e.result === 'won' });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const c = this.config.colors;
        const p = this.p;
        const phase: FiveLettersPhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        if (ctx.tries !== this.shownTries) {
            this.shownTries = ctx.tries;
            p.grid.commands.emit('setSize', { rows: ctx.tries, cols: LENGTH, cell: this.factory.cellFor(ctx.tries) });
            this.relayout();
        }
        const cells: GridCell[] = [];
        for (let row = 0; row < ctx.tries; row++) {
            const g = ctx.guesses[row];
            for (let i = 0; i < LENGTH; i++) {
                if (g) {
                    const m = g.marks[i];
                    cells.push({ text: g.word[i], fill: m === 'hit' ? c.hit : m === 'near' ? c.near : c.miss, color: m === 'hit' ? c.ink : m === 'near' ? c.light : c.dim });
                } else if (row === ctx.guesses.length && !ctx.result) cells.push({ text: ctx.entry[i] ?? '', fill: c.light, color: c.ink });
                else cells.push({});
            }
        }
        p.grid.commands.emit('setCells', cells);
        const row = ctx.guesses.length;
        p.grid.commands.emit('setSelected', !ctx.result && ctx.entry.length < LENGTH ? row * LENGTH + ctx.entry.length : null);
        p.keys.commands.emit('setStates', keyStates(ctx.guesses) as Record<string, LetterState>);
        p.keys.commands.emit('setEnabled', phase === 'playing');
        p.tries.commands.emit('setText', `${t.tries} ${Math.min(ctx.guesses.length + (ctx.result ? 0 : 1), ctx.tries)}/${ctx.tries}`);
        p.streak.commands.emit('setText', `${t.streak} ${loadStreak()}`);
        p.status.commands.emit('setText', phase === 'playing' ? this.message || t.start : '');
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['ERASE', 'GUESS'] : ['NEW']);
        p.tools.commands.emit('setEnabled', { id: 'GUESS', enabled: ctx.entry.length === LENGTH });
        p.tools.commands.emit('setEnabled', { id: 'ERASE', enabled: ctx.entry.length > 0 });
    }
}
