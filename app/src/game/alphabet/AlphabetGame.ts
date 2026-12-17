import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { AlphabetFactory, type AlphabetComponents } from './AlphabetFactory';
import type { AlphabetLogic } from './AlphabetLogic';
import { DEFAULT_ALPHABET_CONFIG, type AlphabetConfig } from './config';
import { LEVELS, WORDS } from './rules';
import type { AlphabetEmitted, AlphabetPhase } from './types';

export interface AlphabetCommands {
    restart: void;
}

export interface AlphabetOutput {
    phase: AlphabetPhase;
    right: void;
    wrong: void;
    done: { stars: number };
}

type Emitted<T extends AlphabetEmitted['type']> = Extract<AlphabetEmitted, { type: T }>;

/** How long a found letter stays before the next question, ms. */
const NEXT_QUESTION_MS = 1300;

/**
 * „Азбука“: the alphabet for small children. This class connects the card (`AlphabetCard`) to `AlphabetLogic`:
 * a tile → CHOOSE, the logic's answer → the tile flies into its place or shakes; a moment later ADVANCE brings
 * the next question; a round → „Браво!“ with stars and confetti, then the next round by itself.
 */
export class AlphabetGame extends PuzzleGame<AlphabetConfig, AlphabetCommands, AlphabetOutput> {
    private readonly factory: AlphabetFactory;
    private logic!: AlphabetLogic;
    private wait: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<AlphabetConfig> | undefined, host: GameHost) {
        super('Alphabet', DEFAULT_ALPHABET_CONFIG, settings, host);
        this.factory = new AlphabetFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): AlphabetComponents {
        return this.parts as AlphabetComponents;
    }

    protected screen(): AlphabetComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.clearTimer();
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.clearTimer();
        this.logic?.destroy();
    }

    private clearTimer(): void {
        if (this.wait) clearTimeout(this.wait);
        this.wait = null;
    }

    private later(ms: number, then: () => void): void {
        this.clearTimer();
        this.wait = setTimeout(() => {
            this.wait = null;
            then();
        }, ms);
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.card.output.on('choose'), (index) => this.logic.send({ type: 'CHOOSE', index }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends AlphabetEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('question', (e) => {
            this.level = e.level;
            this.hideBanner();
            const word = WORDS[e.word];
            const mode = (LEVELS[e.level] ?? LEVELS.easy).mode;
            p.card.commands.emit('setQuestion', { mode, letter: word.letter, word: word.word, image: this.factory.picture(e.word), sign: word.sign, choices: e.choices, at: e.at, of: e.of });
            p.hint.commands.emit('setText', t.hints[mode]);
        });
        on('right', (e) => {
            p.card.commands.emit('answer', { index: e.index, right: true });
            p.hint.commands.emit('setText', t.right.replace('{word}', WORDS[e.word].word));
            this.notify('right');
            this.later(NEXT_QUESTION_MS, () => this.logic.send({ type: 'ADVANCE' }));
        });
        on('wrong', (e) => {
            p.card.commands.emit('answer', { index: e.index, right: false });
            this.notify('wrong');
        });
        on('done', (e) => {
            p.card.commands.emit('celebrate');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('done', { stars: e.stars });
            this.later(NEXT_ROUND_MS, () => this.logic.send({ type: 'NEXT' }));
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: AlphabetPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.card.commands.emit('setInteractive', phase === 'playing' && !s.context.solved);
    }
}
