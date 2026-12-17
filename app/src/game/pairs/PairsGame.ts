import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { PairsFactory, type PairsComponents } from './PairsFactory';
import type { PairsLogic } from './PairsLogic';
import { DEFAULT_PAIRS_CONFIG, type PairsConfig } from './config';
import type { PairsEmitted, PairsPhase } from './types';

export interface PairsCommands {
    restart: void;
}

export interface PairsOutput {
    phase: PairsPhase;
    opened: void;
    matched: void;
    missed: void;
    won: { stars: number };
}

type Emitted<T extends PairsEmitted['type']> = Extract<PairsEmitted, { type: T }>;

/** How long two different cards stay open before they turn back, ms. */
const SHOW_MS = 1100;

/**
 * „Двойки“: memory for small children – turn two cards, find the same animals. This class connects
 * the cards (`PairGrid`) to `PairsLogic`: taps → FLIP, two different cards → CLOSE after a moment,
 * a finished table → „Браво!“ with stars, then a new deal by itself.
 */
export class PairsGame extends PuzzleGame<PairsConfig, PairsCommands, PairsOutput> {
    private readonly factory: PairsFactory;
    private logic!: PairsLogic;
    private closeTimer: ReturnType<typeof setTimeout> | null = null;
    private nextTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<PairsConfig> | undefined, host: GameHost) {
        super('Pairs', DEFAULT_PAIRS_CONFIG, settings, host);
        this.factory = new PairsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): PairsComponents {
        return this.parts as PairsComponents;
    }

    protected screen(): PairsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.clearTimers();
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.clearTimers();
        this.logic?.destroy();
    }

    private clearTimers(): void {
        if (this.closeTimer) clearTimeout(this.closeTimer);
        if (this.nextTimer) clearTimeout(this.nextTimer);
        this.closeTimer = this.nextTimer = null;
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('tap'), (index) => this.logic.send({ type: 'FLIP', index }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends PairsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.level = e.level;
            this.hideBanner();
            p.grid.commands.emit('setCards', { cols: e.cols, rows: e.rows, card: this.config.cards[e.level] ?? 100 });
            this.relayout();
        });
        on('opened', (e) => {
            if (this.closeTimer) clearTimeout(this.closeTimer);
            p.grid.commands.emit('open', { index: e.index, face: e.face });
            this.notify('opened');
        });
        on('closed', (e) => p.grid.commands.emit('close', e.indices));
        on('matched', (e) => {
            p.grid.commands.emit('match', e.indices);
            this.notify('matched');
        });
        on('missed', () => {
            this.closeTimer = setTimeout(() => this.logic.send({ type: 'CLOSE' }), SHOW_MS);
            this.notify('missed');
        });
        on('won', (e) => {
            const t = this.config.texts;
            p.grid.commands.emit('celebrate');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('won', { stars: e.stars });
            this.nextTimer = setTimeout(() => this.newGame(this.level), NEXT_ROUND_MS);
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: PairsPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'won', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.grid.commands.emit('setInteractive', phase === 'playing');
    }
}
