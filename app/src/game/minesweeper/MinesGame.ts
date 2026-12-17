import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { MINE_COLORS, MinesFactory, type MinesComponents } from './MinesFactory';
import type { MinesLogic } from './MinesLogic';
import { DEFAULT_MINES_CONFIG, type MinesConfig } from './config';
import { flagsLeft } from './moves';
import type { MinesContext, MinesEmitted, MinesPhase } from './types';

export interface MinesCommands {
    restart: void;
}

export interface MinesOutput {
    phase: MinesPhase;
    revealed: { cells: number };
    flagged: { on: boolean };
    exploded: void;
    won: { time: number };
}

type Emitted<T extends MinesEmitted['type']> = Extract<MinesEmitted, { type: T }>;

const PHASES: MinesPhase[] = ['playing', 'won', 'lost'];

/**
 * „Миночистач“: open every cell without a mine. A tap opens a cell (or, in flag mode, flags it);
 * holding a cell flags it; a tap on an open number with all its flags opens the rest around it.
 * This class connects the field (`CellGrid`) and the buttons to `MinesLogic` and draws the state:
 * closed cells raised, flags, open numbers in their colours, and at the end the mines and wrong flags.
 */
export class MinesGame extends PuzzleGame<MinesConfig, MinesCommands, MinesOutput> {
    private readonly factory: MinesFactory;
    private logic!: MinesLogic;
    private flagMode = false;

    constructor(settings: Settings<MinesConfig> | undefined, host: GameHost) {
        super('Minesweeper', DEFAULT_MINES_CONFIG, settings, host);
        this.factory = new MinesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): MinesComponents {
        return this.parts as MinesComponents;
    }

    protected screen(): MinesComponents {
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

    private phase(): MinesPhase | null {
        const s = this.logic.snapshot;
        return s ? PHASES.find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('tap'), (cell) => this.logic.send(this.flagMode ? { type: 'FLAG', cell } : { type: 'REVEAL', cell }));
        this.listen(p.grid.output.on('hold'), (cell) => this.logic.send({ type: 'FLAG', cell }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'NEW') this.newGame(this.level);
            if (id === 'MODE') this.setFlagMode(!this.flagMode);
        });
        const on = <T extends MinesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            this.setFlagMode(false);
            p.grid.commands.emit('setSize', { rows: e.rows, cols: e.cols, cell: this.config.cells[e.level] ?? 36 });
            this.relayout();
        });
        on('revealed', (e) => this.notify('revealed', { cells: e.cells.length }));
        on('flagged', (e) => this.notify('flagged', { on: e.on }));
        on('exploded', () => {
            p.grid.commands.emit('shake');
            this.notify('exploded');
        });
        on('won', (e) => {
            const t = this.config.texts;
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{time}', clock(e.time)), tone: 'success' });
            this.notify('won', { time: e.time });
        });
        on('lost', () => this.showBanner({ title: this.config.texts.lost, subtitle: this.config.texts.lostDetails, tone: 'danger' }));
        this.listen(this.logic.state$, () => this.showState());
    }

    private setFlagMode(on: boolean): void {
        const t = this.config.texts;
        this.flagMode = on;
        this.p.tools.commands.emit('setLabel', { id: 'MODE', label: on ? `⚑ ${t.flag}` : t.open });
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.p.tools.commands.emit('showOnly', phase === 'playing' ? ['MODE'] : ['NEW']);
        const p = this.p;
        p.minesLeft.commands.emit('setText', `${this.config.texts.mines} ${flagsLeft(ctx)}`);
        p.grid.commands.emit('setCells', ctx.revealed.map((_, cell) => this.look(ctx, cell)));
        p.grid.commands.emit('setInteractive', phase === 'playing');
        p.tools.commands.emit('setEnabled', { id: 'MODE', enabled: phase === 'playing' });
        this.tick();
    }

    private look(ctx: MinesContext, cell: number): GridCell {
        const over = ctx.finishedAt !== null;
        const mine = ctx.field[cell] ?? false;
        if (ctx.exploded === cell) return { fill: MINE_COLORS.exploded, icon: 'mineHit' };
        if (!ctx.revealed[cell]) {
            if (ctx.flags[cell]) return { raised: true, icon: over && ctx.exploded !== null && !mine ? 'cross' : 'flag' };
            if (over && mine && ctx.exploded !== null) return { icon: 'mine' };
            return { raised: true };
        }
        const n = ctx.counts[cell] ?? 0;
        return n ? { text: String(n), color: MINE_COLORS.numbers[n - 1] } : {};
    }

    protected tick(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        const ms = ctx.startedAt === null ? 0 : (ctx.finishedAt ?? Date.now()) - ctx.startedAt;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock(ms)}`);
    }
}
