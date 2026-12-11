import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { LightsOutFactory, type LightsOutComponents } from './LightsOutFactory';
import type { LightsOutLogic } from './LightsOutLogic';
import { DEFAULT_LIGHTS_OUT_CONFIG, type LightsOutConfig } from './config';
import { lit } from './rules';
import type { LightsOutEmitted, LightsOutPhase } from './types';

export interface LightsOutCommands {
    restart: void;
}

export interface LightsOutOutput {
    phase: LightsOutPhase;
    pressed: { lit: number };
    won: void;
}

type Emitted<T extends LightsOutEmitted['type']> = Extract<LightsOutEmitted, { type: T }>;

/**
 * „Изгаси светлините“: the lamps are raised `CellGrid` squares, gold when lit. A tap presses a lamp (it and
 * its neighbours flash and switch); „Подсказка“ rings the next lamp of a fewest-presses way.
 */
export class LightsOutGame extends PuzzleGame<LightsOutConfig, LightsOutCommands, LightsOutOutput> {
    private readonly factory: LightsOutFactory;
    private logic!: LightsOutLogic;
    private hinted: number | null = null;
    private shownSize = 0;

    constructor(settings: Settings<LightsOutConfig> | undefined, host: GameHost) {
        super('LightsOut', DEFAULT_LIGHTS_OUT_CONFIG, settings, host);
        this.factory = new LightsOutFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): LightsOutComponents {
        return this.parts as LightsOutComponents;
    }

    protected screen(): LightsOutComponents {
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
        this.listen(p.grid.output.on('tap'), (cell) => this.logic.send({ type: 'PRESS', cell }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'RESET') {
                this.hinted = null;
                this.logic.send({ type: 'RESET' });
            }
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends LightsOutEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.hinted = null;
        });
        on('pressed', (e) => {
            this.hinted = null;
            p.grid.commands.emit('flash', e.toggled);
            this.notify('pressed', { lit: e.lit });
        });
        on('hinted', (e) => {
            this.hinted = e.cell;
            this.showState();
        });
        on('won', (e) => {
            this.showBanner({ title: t.won, subtitle: e.moves <= e.fewest ? t.perfect : t.wonDetails.replace('{moves}', String(e.moves)).replace('{fewest}', String(e.fewest)), tone: 'success' });
            this.notify('won');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: LightsOutPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.size !== this.shownSize) {
            this.shownSize = ctx.size;
            p.grid.commands.emit('setSize', { rows: ctx.size, cols: ctx.size, cell: this.config.cells[ctx.level] ?? 64 });
            this.relayout();
        }
        const { on, off } = this.config.colors;
        p.grid.commands.emit('setCells', ctx.lights.map((light) => ({ raised: true, fill: light ? on : off })));
        p.grid.commands.emit('setSelected', this.hinted);
        p.grid.commands.emit('setInteractive', phase === 'playing');
        p.moves.commands.emit('setText', `${t.moves} ${ctx.moves}`);
        p.fewest.commands.emit('setText', `${t.fewest} ${ctx.fewest}`);
        p.status.commands.emit('setText', phase === 'won' ? '' : this.hinted !== null ? t.hintShown : t.lit.replace('{n}', String(lit(ctx.lights))));
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'RESET', 'NEW'] : ['NEW']);
    }
}
