import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { KidsJigsawFactory, type KidsJigsawComponents } from './KidsJigsawFactory';
import type { KidsJigsawLogic } from './KidsJigsawLogic';
import { DEFAULT_KIDS_JIGSAW_CONFIG, type KidsJigsawConfig } from './config';
import { LEVELS } from './rules';
import type { KidsJigsawEmitted, KidsJigsawPhase } from './types';

export interface KidsJigsawCommands {
    restart: void;
}

export interface KidsJigsawOutput {
    phase: KidsJigsawPhase;
    placed: void;
    missed: void;
    done: { stars: number };
}

type Emitted<T extends KidsJigsawEmitted['type']> = Extract<KidsJigsawEmitted, { type: T }>;

/** A „not here“ stays in the line this long, ms. */
const MISSED_MS = 1400;

/**
 * „Пъзел от 4–9 парчета“: a jigsaw for small children on the table of Пъзел с парчета (`JigsawTable`). A piece
 * let go → DROP; on its own place it stays, on another it goes back to the tray (the loose pieces are laid out
 * again); a picture done → „Браво!“ with stars, then the next picture by itself.
 */
export class KidsJigsawGame extends PuzzleGame<KidsJigsawConfig, KidsJigsawCommands, KidsJigsawOutput> {
    private readonly factory: KidsJigsawFactory;
    private logic!: KidsJigsawLogic;
    private wait: ReturnType<typeof setTimeout> | null = null;
    private missedUntil = 0;

    constructor(settings: Settings<KidsJigsawConfig> | undefined, host: GameHost) {
        super('KidsJigsaw', DEFAULT_KIDS_JIGSAW_CONFIG, settings, host);
        this.factory = new KidsJigsawFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): KidsJigsawComponents {
        return this.parts as KidsJigsawComponents;
    }

    protected screen(): KidsJigsawComponents {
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

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.table.output.on('drop'), ({ piece, slot }) => this.logic.send({ type: 'DROP', piece, slot }));
        this.listen(p.tools.output.on('action'), () => {
            this.clearWait();
            this.logic.send({ type: 'NEXT' });
        });
        const on = <T extends KidsJigsawEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.level = e.level;
            this.clearWait();
            this.hideBanner();
            const c = this.logic.snapshot!.context;
            p.table.commands.emit('setPuzzle', { picture: this.factory.picture(c.picture), cols: c.size, rows: c.size, edges: c.edges, seed: c.seed });
            p.table.commands.emit('setGhost', (LEVELS[c.level] ?? LEVELS.easy).ghost);
        });
        on('placed', () => {
            p.table.commands.emit('setPlaced', this.logic.snapshot!.context.placed);
            this.notify('placed');
        });
        on('missed', () => {
            // back to the tray with the other loose pieces
            p.table.commands.emit('scatter', this.logic.snapshot!.context.seed);
            this.missedUntil = Date.now() + MISSED_MS;
            this.showState();
            this.notify('missed');
            this.afterDelay(MISSED_MS + 20, () => this.showState());
        });
        on('done', (e) => {
            p.table.commands.emit('setGhost', false);
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('done', { stars: e.stars });
            this.wait = setTimeout(() => {
                this.wait = null;
                this.logic.send({ type: 'NEXT' });
            }, NEXT_ROUND_MS);
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: KidsJigsawPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done');
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.table.commands.emit('setInteractive', phase === 'playing');
        const placed = s.context.placed.filter(Boolean).length;
        const left = s.context.placed.length - placed;
        const line = phase === 'done' ? '' : Date.now() < this.missedUntil ? t.missed : placed === 0 ? t.hint : left === 1 ? t.lastOne : t.left.replace('{n}', String(left));
        this.p.hint.commands.emit('setText', line);
    }
}
