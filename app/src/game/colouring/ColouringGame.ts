import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ColouringFactory, type ColouringComponents } from './ColouringFactory';
import type { ColouringLogic } from './ColouringLogic';
import { DEFAULT_COLOURING_CONFIG, type ColouringConfig } from './config';
import { PICTURES, SIZE } from './rules';
import type { ColouringEmitted, ColouringPhase } from './types';

export interface ColouringCommands {
    restart: void;
}

export interface ColouringOutput {
    phase: ColouringPhase;
    picked: void;
    painted: void;
    /** A paint that differs from the sample. */
    wrong: void;
    done: { stars: number };
}

type Emitted<T extends ColouringEmitted['type']> = Extract<ColouringEmitted, { type: T }>;

/**
 * „Оцветяване“: a colouring book for small children. This class connects the page (`ColouringBoard`) to
 * `ColouringLogic`: a pot → PICK, an area → PAINT, the logic's answer → the area fills (or goes back with UNDO);
 * a coloured picture → „Браво!“ with stars and confetti, then the next picture by itself.
 */
export class ColouringGame extends PuzzleGame<ColouringConfig, ColouringCommands, ColouringOutput> {
    private readonly factory: ColouringFactory;
    private logic!: ColouringLogic;
    private nextTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<ColouringConfig> | undefined, host: GameHost) {
        super('Colouring', DEFAULT_COLOURING_CONFIG, settings, host);
        this.factory = new ColouringFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ColouringComponents {
        return this.parts as ColouringComponents;
    }

    protected screen(): ColouringComponents {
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
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.book.output.on('pick'), (colour) => this.logic.send({ type: 'PICK', colour }));
        this.listen(p.book.output.on('tap'), (area) => this.logic.send({ type: 'PAINT', area }));
        this.listen(p.tools.output.on('action'), (id) => this.logic.send({ type: id === 'UNDO' ? 'UNDO' : 'SKIP' }));
        const on = <T extends ColouringEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.level = e.level;
            this.clearTimer();
            this.hideBanner();
            const picture = PICTURES[e.picture];
            p.book.commands.emit('setPicture', { size: SIZE, areas: picture.areas.map((a) => a.shape), lines: picture.lines, dots: picture.dots, sample: e.sample ? picture.areas.map((a) => a.colour) : null });
            p.book.commands.emit('select', this.logic.snapshot?.context.selected ?? 0);
            p.hint.commands.emit('setText', e.sample ? t.sampleHint : t.hint);
        });
        on('picked', (e) => {
            p.book.commands.emit('select', e.colour);
            this.notify('picked');
        });
        on('painted', (e) => {
            p.book.commands.emit('paint', { area: e.area, colour: e.colour });
            this.notify(e.wrong ? 'wrong' : 'painted');
        });
        on('done', (e) => {
            const name = PICTURES[this.logic.snapshot?.context.picture ?? 0].name;
            p.book.commands.emit('celebrate');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won.replace('{name}', name), tone: 'success' });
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
        const phase: ColouringPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done');
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.book.commands.emit('setInteractive', phase === 'playing');
        this.p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: phase === 'playing' && s.context.history.length > 0 });
        this.p.tools.commands.emit('setEnabled', { id: 'SKIP', enabled: phase === 'playing' });
    }
}
