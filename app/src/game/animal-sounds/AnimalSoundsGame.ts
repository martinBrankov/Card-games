import type { Modal, Settings } from '../../components';
import type { AnimalVoice } from '../base/GameEntry';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { AnimalSoundsFactory, type AnimalSoundsComponents } from './AnimalSoundsFactory';
import type { AnimalSoundsLogic } from './AnimalSoundsLogic';
import { DEFAULT_ANIMAL_SOUNDS_CONFIG, type AnimalSoundsConfig } from './config';
import { ANIMALS } from './rules';
import type { AnimalSoundsEmitted, AnimalSoundsPhase } from './types';

export interface AnimalSoundsCommands {
    restart: void;
}

export interface AnimalSoundsOutput {
    phase: AnimalSoundsPhase;
    /** An animal's voice to play (core synthesizes it). */
    voice: AnimalVoice;
    wrong: void;
    done: { stars: number };
}

type Emitted<T extends AnimalSoundsEmitted['type']> = Extract<AnimalSoundsEmitted, { type: T }>;

/** The voice comes this long after a new question; after the right card the next question comes this long later, ms. */
const VOICE_DELAY_MS = 450;
const NEXT_QUESTION_MS = 1500;

/**
 * „Звуци на животни“: for small children. This class connects the cards (`AnimalCards`) to `AnimalSoundsLogic`: a
 * new question plays its voice (`voice` output – core's `Sound` synthesizes it), the speaker plays it again, a card →
 * CHOOSE; the right card answers with its voice and the next question comes, a wrong one says its own voice;
 * a round → „Браво!“ with stars and confetti, then the next round by itself.
 */
export class AnimalSoundsGame extends PuzzleGame<AnimalSoundsConfig, AnimalSoundsCommands, AnimalSoundsOutput> {
    private readonly factory: AnimalSoundsFactory;
    private logic!: AnimalSoundsLogic;
    private wait: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<AnimalSoundsConfig> | undefined, host: GameHost) {
        super('AnimalSounds', DEFAULT_ANIMAL_SOUNDS_CONFIG, settings, host);
        this.factory = new AnimalSoundsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): AnimalSoundsComponents {
        return this.parts as AnimalSoundsComponents;
    }

    protected screen(): AnimalSoundsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.clearWait();
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.clearWait();
        this.logic?.destroy();
    }

    private clearWait(): void {
        if (this.wait) clearTimeout(this.wait);
        this.wait = null;
    }

    private later(ms: number, then: () => void): void {
        this.clearWait();
        this.wait = setTimeout(() => {
            this.wait = null;
            then();
        }, ms);
    }

    /** The animal's voice: the speaker rings and the sound plays. */
    private say(animal: number): void {
        this.p.cards.commands.emit('ring');
        this.notify('voice', ANIMALS[animal].voice);
    }

    private current(): number | null {
        const c = this.logic.snapshot?.context;
        return c && c.questions[c.at] ? c.questions[c.at].animal : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.cards.output.on('choose'), (index) => this.logic.send({ type: 'CHOOSE', index }));
        this.listen(p.cards.output.on('listen'), () => {
            const animal = this.current();
            if (animal !== null) this.say(animal);
        });
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends AnimalSoundsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('question', (e) => {
            this.level = e.level;
            this.hideBanner();
            const q = this.logic.snapshot!.context.questions[e.at];
            p.cards.commands.emit('setQuestion', { says: ANIMALS[q.animal].says, cards: q.cards.map((a) => this.factory.card(a)), at: e.at, of: e.of });
            p.hint.commands.emit('setText', t.hint);
            this.later(VOICE_DELAY_MS, () => this.say(q.animal));
        });
        on('right', (e) => {
            p.cards.commands.emit('answer', { index: e.index, right: true });
            p.hint.commands.emit('setText', t.right.replace('{name}', ANIMALS[e.animal].name));
            this.say(e.animal);
            this.later(NEXT_QUESTION_MS, () => this.logic.send({ type: 'ADVANCE' }));
        });
        on('wrong', (e) => {
            const c = this.logic.snapshot!.context;
            p.cards.commands.emit('answer', { index: e.index, right: false });
            this.notify('voice', ANIMALS[c.questions[c.at].cards[e.index]].voice);
            this.notify('wrong');
        });
        on('done', (e) => {
            p.cards.commands.emit('celebrate');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('done', { stars: e.stars });
            this.later(NEXT_ROUND_MS, () => this.logic.send({ type: 'NEXT' }));
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: AnimalSoundsPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.cards.commands.emit('setInteractive', phase === 'playing' && !s.context.solved);
    }
}
