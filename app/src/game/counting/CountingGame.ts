import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { CountingFactory, type CountingComponents } from './CountingFactory';
import type { CountingLogic } from './CountingLogic';
import { DEFAULT_COUNTING_CONFIG, type CountingConfig } from './config';
import { KINDS } from './rules';
import type { CountingEmitted, CountingPhase } from './types';

export interface CountingCommands {
    restart: void;
}

export interface CountingOutput {
    phase: CountingPhase;
    counted: void;
    right: void;
    wrong: void;
    done: { stars: number };
}

type Emitted<T extends CountingEmitted['type']> = Extract<CountingEmitted, { type: T }>;

/** After the right number the things count themselves (this long each, ms), then the next question comes. */
const COUNT_MS = 170;
const AFTER_MS = 900;

/**
 * „Броене“: counting for small children. This class connects the mat (`CountingMat`) to `CountingLogic`: a number
 * tile → CHOOSE, the logic's answer → the things count themselves or the tile shakes; then ADVANCE brings the next
 * question; a round → „Браво!“ with stars and confetti, then the next round by itself.
 */
export class CountingGame extends PuzzleGame<CountingConfig, CountingCommands, CountingOutput> {
    private readonly factory: CountingFactory;
    private logic!: CountingLogic;
    private wait: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<CountingConfig> | undefined, host: GameHost) {
        super('Counting', DEFAULT_COUNTING_CONFIG, settings, host);
        this.factory = new CountingFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CountingComponents {
        return this.parts as CountingComponents;
    }

    protected screen(): CountingComponents {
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

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.mat.output.on('choose'), (index) => this.logic.send({ type: 'CHOOSE', index }));
        this.listen(p.mat.output.on('counted'), () => this.notify('counted'));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends CountingEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('question', (e) => {
            this.level = e.level;
            this.hideBanner();
            const q = this.logic.snapshot!.context.questions[e.at];
            const thing = (kind: number) => ({ image: this.factory.picture(kind), colour: KINDS[kind].colour });
            p.mat.commands.emit('setQuestion', {
                things: q.items.map((i) => ({ x: i.x, y: i.y, target: i.target, ...thing(i.kind) })),
                size: q.size,
                ask: q.other === null ? null : thing(q.kind),
                choices: q.choices,
                at: e.at,
                of: e.of,
            });
            p.hint.commands.emit('setText', q.other === null ? t.howMany : t.howManyOf.replace('{name}', KINDS[q.kind].name));
        });
        on('right', (e) => {
            p.mat.commands.emit('answer', { index: e.index, right: true });
            p.hint.commands.emit('setText', t.right.replace('{count}', String(e.count)));
            this.notify('right');
            this.later(AFTER_MS + e.count * COUNT_MS, () => this.logic.send({ type: 'ADVANCE' }));
        });
        on('wrong', (e) => {
            p.mat.commands.emit('answer', { index: e.index, right: false });
            this.notify('wrong');
        });
        on('done', (e) => {
            p.mat.commands.emit('celebrate');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('done', { stars: e.stars });
            this.later(NEXT_ROUND_MS, () => this.logic.send({ type: 'NEXT' }));
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: CountingPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.mat.commands.emit('setInteractive', phase === 'playing' && !s.context.solved);
    }
}
