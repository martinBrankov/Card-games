import type { LetterState, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { HangmanFactory, type HangmanComponents } from './HangmanFactory';
import type { HangmanLogic } from './HangmanLogic';
import { DEFAULT_HANGMAN_CONFIG, type HangmanConfig } from './config';
import { pattern } from './rules';
import type { HangmanContext, HangmanEmitted, HangmanPhase } from './types';

export interface HangmanCommands {
    restart: void;
}

export interface HangmanOutput {
    phase: HangmanPhase;
    hit: void;
    miss: void;
    won: { streak: number };
    lost: void;
}

type Emitted<T extends HangmanEmitted['type']> = Extract<HangmanEmitted, { type: T }>;

/**
 * „Бесеница“: guess the word letter by letter before the figure is complete. This class connects the
 * letter keys (`LetterPicker`) to `HangmanLogic` and shows the state: the word with its gaps, the
 * gallows (`Gallows`, one part per wrong letter), the keys tried (gold = in the word, dark = not),
 * the category, the mistakes and the streak.
 */
export class HangmanGame extends PuzzleGame<HangmanConfig, HangmanCommands, HangmanOutput> {
    private readonly factory: HangmanFactory;
    private logic!: HangmanLogic;

    constructor(settings: Settings<HangmanConfig> | undefined, host: GameHost) {
        super('Hangman', DEFAULT_HANGMAN_CONFIG, settings, host);
        this.factory = new HangmanFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): HangmanComponents {
        return this.parts as HangmanComponents;
    }

    protected screen(): HangmanComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ words: this.config.words, maxWrong: this.config.maxWrong });
    }

    protected newGame(): void {
        this.logic.send({ type: 'NEW_GAME' });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private phase(): HangmanPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playing', 'won', 'lost'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.letters.output.on('pick'), (letter) => this.logic.send({ type: 'GUESS', letter }));
        this.listen(p.tools.output.on('action'), () => this.newGame());
        const on = <T extends HangmanEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            p.gallows.commands.emit('setOutcome', null);
        });
        on('hit', () => this.notify('hit'));
        on('miss', () => this.notify('miss'));
        on('won', (e) => {
            p.gallows.commands.emit('setOutcome', 'won');
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{word}', e.word).replace('{streak}', String(e.streak)), tone: 'success' });
            this.notify('won', { streak: e.streak });
        });
        on('lost', (e) => {
            p.gallows.commands.emit('setOutcome', 'lost');
            this.showBanner({ title: t.lost, subtitle: t.lostDetails.replace('{word}', e.word), tone: 'danger' });
            this.notify('lost');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        const t = this.config.texts;
        const p = this.p;
        // at the end the whole word is shown
        const shown = phase === 'lost' ? [...ctx.word] : pattern(ctx.word, ctx.guessed);
        p.word.commands.emit('setText', shown.map((ch) => (ch === ' ' ? ' ' : ch)).join(' '));
        p.category.commands.emit('setText', ctx.category.toUpperCase());
        p.wrong.commands.emit('setText', `${t.wrong} ${ctx.wrong} / ${ctx.maxWrong}`);
        p.streak.commands.emit('setText', `${t.streak} ${ctx.streak}`);
        p.gallows.commands.emit('setStage', ctx.wrong);
        p.letters.commands.emit('setStates', this.states(ctx));
        p.letters.commands.emit('setEnabled', phase === 'playing');
    }

    private states(ctx: HangmanContext): Record<string, LetterState> {
        return Object.fromEntries(ctx.guessed.map((ch) => [ch, ctx.word.includes(ch) ? 'hit' : 'miss']));
    }
}
