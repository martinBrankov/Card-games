import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ShapesFactory, type ShapesComponents } from './ShapesFactory';
import type { ShapesLogic } from './ShapesLogic';
import { DEFAULT_SHAPES_CONFIG, type ShapesConfig } from './config';
import type { ShapesEmitted, ShapesPhase } from './types';

export interface ShapesCommands {
    restart: void;
}

export interface ShapesOutput {
    phase: ShapesPhase;
    grabbed: void;
    placed: void;
    /** A piece tried in the wrong hole. */
    wrong: void;
    done: { stars: number };
}

type Emitted<T extends ShapesEmitted['type']> = Extract<ShapesEmitted, { type: T }>;

/**
 * „Форми“: a shape sorter for small children – drag each shape into its hole. This class connects the
 * board (`ShapeSorter`) to `ShapesLogic`: drops → DROP, the logic's answer → the piece slides in or
 * goes back; a full board → „Браво!“ with stars, then a new board by itself.
 */
export class ShapesGame extends PuzzleGame<ShapesConfig, ShapesCommands, ShapesOutput> {
    private readonly factory: ShapesFactory;
    private logic!: ShapesLogic;
    private nextTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<ShapesConfig> | undefined, host: GameHost) {
        super('Shapes', DEFAULT_SHAPES_CONFIG, settings, host);
        this.factory = new ShapesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ShapesComponents {
        return this.parts as ShapesComponents;
    }

    protected screen(): ShapesComponents {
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
        if (this.nextTimer) clearTimeout(this.nextTimer);
        this.nextTimer = null;
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.sorter.output.on('grab'), () => this.notify('grabbed'));
        this.listen(p.sorter.output.on('drop'), ({ piece, slot }) => this.logic.send({ type: 'DROP', piece, slot }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends ShapesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.level = e.level;
            this.hideBanner();
            p.sorter.commands.emit('setRound', { slots: e.slots, pieces: e.pieces, hint: e.hint });
        });
        on('placed', (e) => {
            p.sorter.commands.emit('place', { piece: e.piece, slot: e.slot });
            this.notify('placed');
        });
        on('rejected', (e) => {
            p.sorter.commands.emit('reject', e.piece);
            if (e.wrong) this.notify('wrong');
        });
        on('done', (e) => {
            const t = this.config.texts;
            p.sorter.commands.emit('celebrate');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('done', { stars: e.stars });
            this.nextTimer = setTimeout(() => {
                this.nextTimer = null;
                this.logic.send({ type: 'NEXT' });
            }, NEXT_ROUND_MS);
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: ShapesPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.sorter.commands.emit('setInteractive', phase === 'playing');
    }
}
