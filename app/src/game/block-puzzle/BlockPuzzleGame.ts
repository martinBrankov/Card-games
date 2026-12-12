import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BlockPuzzleFactory, type BlockPuzzleComponents } from './BlockPuzzleFactory';
import type { BlockPuzzleLogic } from './BlockPuzzleLogic';
import { DEFAULT_BLOCK_PUZZLE_CONFIG, type BlockPuzzleConfig } from './config';
import { SHAPES, colourOf } from './rules';
import type { BlockPuzzleEmitted, BlockPuzzlePhase } from './types';

export interface BlockPuzzleCommands {
    restart: void;
}

export interface BlockPuzzleOutput {
    phase: BlockPuzzlePhase;
    placed: void;
    refused: void;
    cleared: number;
    over: void;
}

type Emitted<T extends BlockPuzzleEmitted['type']> = Extract<BlockPuzzleEmitted, { type: T }>;

const BEST_KEY = 'block-puzzle.best';

/** The best score per level. */
function loadBest(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function saveBest(level: string, score: number): void {
    try {
        globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify({ ...loadBest(), [level]: score }));
    } catch {
        // no storage
    }
}

/** „Блоков пъзел 10 × 10“: pieces dragged from the tray onto the board (`BlockGrid`) are laid by the logic. */
export class BlockPuzzleGame extends PuzzleGame<BlockPuzzleConfig, BlockPuzzleCommands, BlockPuzzleOutput> {
    private readonly factory: BlockPuzzleFactory;
    private logic!: BlockPuzzleLogic;
    private shownBoard: unknown = null;
    private shownTray: unknown = null;
    private note = '';

    constructor(settings: Settings<BlockPuzzleConfig> | undefined, host: GameHost) {
        super('BlockPuzzle', DEFAULT_BLOCK_PUZZLE_CONFIG, settings, host);
        this.factory = new BlockPuzzleFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BlockPuzzleComponents {
        return this.parts as BlockPuzzleComponents;
    }

    protected screen(): BlockPuzzleComponents {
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
        this.listen(p.grid.output.on('place'), ({ slot, cell }) => this.logic.send({ type: 'PLACE', slot, cell }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends BlockPuzzleEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('placed', () => this.notify('placed'));
        on('refused', () => {
            this.note = t.refused;
            this.notify('refused');
        });
        on('cleared', (e) => {
            p.grid.commands.emit('flash', { rows: e.rows, cols: e.cols });
            if (e.combo > 1) this.note = t.combo.replace('{n}', String(Math.min(5, e.combo)));
            this.notify('cleared', e.rows.length + e.cols.length);
        });
        on('hinted', (e) => p.grid.commands.emit('showHint', { slot: e.slot, cell: e.cell }));
        on('over', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            const details = t.overDetails.replace('{score}', String(e.score)).replace('{lines}', String(e.lines));
            this.showBanner({ title: t.over, subtitle: details + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: BlockPuzzlePhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        if (ctx.board !== this.shownBoard) {
            this.shownBoard = ctx.board;
            p.grid.commands.emit('setBoard', ctx.board);
        }
        if (ctx.tray !== this.shownTray) {
            this.shownTray = ctx.tray;
            p.grid.commands.emit('setTray', ctx.tray.map((shape) => (shape ? { cells: SHAPES[shape].map((c) => [...c] as [number, number]), colour: colourOf(shape) } : null)));
        }
        p.grid.commands.emit('setOver', phase === 'over');
        p.grid.commands.emit('setInteractive', phase === 'playing');
        p.score.commands.emit('setText', `${t.score} ${ctx.score}`);
        p.best.commands.emit('setText', `${t.best} ${Math.max(loadBest()[ctx.level] ?? 0, ctx.score)}`);
        const note = this.note;
        this.note = '';
        p.status.commands.emit('setText', phase === 'over' ? '' : note || (ctx.moves === 0 ? t.start : t.status.replace('{lines}', String(ctx.lines))));
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'NEW'] : ['NEW']);
    }
}
