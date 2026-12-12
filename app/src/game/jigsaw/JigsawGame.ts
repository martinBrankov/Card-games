import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { JigsawFactory, type JigsawComponents } from './JigsawFactory';
import type { JigsawLogic } from './JigsawLogic';
import { DEFAULT_JIGSAW_CONFIG, type JigsawConfig } from './config';
import { PICTURES } from './rules';
import type { JigsawContext, JigsawEmitted, JigsawPhase } from './types';

export interface JigsawCommands {
    restart: void;
}

export interface JigsawOutput {
    phase: JigsawPhase;
    placed: void;
    missed: void;
    won: void;
}

type Emitted<T extends JigsawEmitted['type']> = Extract<JigsawEmitted, { type: T }>;

const PICTURE_KEY = 'jigsaw.picture';

/** The picture played last (a new visit starts with it, cut anew). */
function loadPicture(): number {
    try {
        return Number(globalThis.localStorage?.getItem(PICTURE_KEY) ?? 0) || 0;
    } catch {
        return 0;
    }
}

function savePicture(index: number): void {
    try {
        globalThis.localStorage?.setItem(PICTURE_KEY, String(index));
    } catch {
        // no storage
    }
}

/** „Пъзел с парчета“: pieces dragged on the table (`JigsawTable`) are placed by the logic; hints, the faint picture, shuffling. */
export class JigsawGame extends PuzzleGame<JigsawConfig, JigsawCommands, JigsawOutput> {
    private readonly factory: JigsawFactory;
    private logic!: JigsawLogic;
    private shownEdges: unknown = null;
    private shownSeed = 0;
    private shownPlaced: unknown = null;

    constructor(settings: Settings<JigsawConfig> | undefined, host: GameHost) {
        super('Jigsaw', DEFAULT_JIGSAW_CONFIG, settings, host);
        this.factory = new JigsawFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): JigsawComponents {
        return this.parts as JigsawComponents;
    }

    private get ctx(): JigsawContext | undefined {
        return this.logic?.snapshot?.context;
    }

    protected screen(): JigsawComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level, picture: loadPicture() });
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
        this.listen(p.table.output.on('drop'), ({ piece, slot }) => this.logic.send({ type: 'DROP', piece, slot }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'GHOST') this.logic.send({ type: 'GHOST' });
            if (id === 'SCATTER') this.logic.send({ type: 'SCATTER' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends JigsawEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            savePicture(e.picture);
            this.hideBanner();
        });
        on('placed', () => this.notify('placed'));
        on('missed', () => this.notify('missed'));
        on('won', (e) => {
            const ctx = this.ctx;
            const details = t.wonDetails
                .replace('{time}', clock(e.time))
                .replace('{picture}', String((ctx?.picture ?? 0) + 1))
                .replace('{total}', String(PICTURES));
            this.showBanner({ title: t.won, subtitle: details + (e.hints ? t.wonHints.replace('{hints}', String(e.hints)) : ''), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: JigsawPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.edges !== this.shownEdges) {
            this.shownEdges = ctx.edges;
            this.shownSeed = ctx.seed;
            this.shownPlaced = null;
            p.table.commands.emit('setPuzzle', { picture: this.factory.picture(ctx.picture), cols: ctx.cols, rows: ctx.rows, edges: ctx.edges, seed: ctx.seed });
        }
        if (ctx.seed !== this.shownSeed) {
            this.shownSeed = ctx.seed;
            p.table.commands.emit('scatter', ctx.seed);
        }
        if (ctx.placed !== this.shownPlaced) {
            this.shownPlaced = ctx.placed;
            p.table.commands.emit('setPlaced', ctx.placed);
        }
        p.table.commands.emit('setGhost', ctx.ghost && phase === 'playing');
        p.table.commands.emit('setInteractive', phase === 'playing');
        const done = ctx.placed.filter(Boolean).length;
        const left = ctx.placed.length - done;
        p.pieces.commands.emit('setText', `${t.pieces} ${done}/${ctx.placed.length}`);
        p.status.commands.emit('setText', phase === 'won' ? '' : done === 0 ? t.start : left === 1 ? t.lastOne : t.left.replace('{n}', String(left)));
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'GHOST', 'SCATTER', 'NEW'] : ['NEW']);
        this.tick();
    }

    protected tick(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
