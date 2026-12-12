import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { TangramFactory, type TangramComponents } from './TangramFactory';
import type { TangramLogic } from './TangramLogic';
import { DEFAULT_TANGRAM_CONFIG, type TangramConfig } from './config';
import { KINDS, polygonOf, quartersOf, type Placement } from './rules';
import type { TangramContext, TangramEmitted, TangramPhase } from './types';

export interface TangramCommands {
    restart: void;
}

export interface TangramOutput {
    phase: TangramPhase;
    moved: void;
    fitted: void;
    turned: void;
    won: void;
}

type Emitted<T extends TangramEmitted['type']> = Extract<TangramEmitted, { type: T }>;

const SOLVED_KEY = 'tangram.solved';

/** Figures solved per level. */
function loadSolved(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(SOLVED_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function countSolved(level: string): void {
    try {
        const all = loadSolved();
        globalThis.localStorage?.setItem(SOLVED_KEY, JSON.stringify({ ...all, [level]: (all[level] ?? 0) + 1 }));
    } catch {
        // no storage
    }
}

const flat = (pieces: Placement[]) => pieces.map((p, i) => polygonOf(KINDS[i], p).flat());

/** „Танграм“: pieces dragged and tapped on the board (`TangramBoard`); the logic lands, turns and checks them. */
export class TangramGame extends PuzzleGame<TangramConfig, TangramCommands, TangramOutput> {
    private readonly factory: TangramFactory;
    private logic!: TangramLogic;
    private shownFigure: unknown = null;
    private shownPieces: unknown = null;

    constructor(settings: Settings<TangramConfig> | undefined, host: GameHost) {
        super('Tangram', DEFAULT_TANGRAM_CONFIG, settings, host);
        this.factory = new TangramFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): TangramComponents {
        return this.parts as TangramComponents;
    }

    private get ctx(): TangramContext | undefined {
        return this.logic?.snapshot?.context;
    }

    protected screen(): TangramComponents {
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
        this.listen(p.board.output.on('move'), ({ piece, dx, dy }) => this.logic.send({ type: 'MOVE', piece, dx, dy }));
        this.listen(p.board.output.on('tap'), (piece) => this.logic.send({ type: 'TURN', piece }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'RESET') this.logic.send({ type: 'RESET' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends TangramEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('moved', (e) => this.notify(e.inside ? 'fitted' : 'moved'));
        on('turned', () => this.notify('turned'));
        on('won', (e) => {
            countSolved(this.level);
            const details = t.wonDetails.replace('{time}', clock(e.time)).replace('{moves}', String(e.moves));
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
        const phase: TangramPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.solution !== this.shownFigure) {
            this.shownFigure = ctx.solution;
            p.board.commands.emit('setFigure', { polygons: flat(ctx.solution), lines: ctx.lines });
        }
        if (ctx.pieces !== this.shownPieces) {
            this.shownPieces = ctx.pieces;
            p.board.commands.emit('setPieces', flat(ctx.pieces));
        }
        p.board.commands.emit('setWon', phase === 'won');
        p.board.commands.emit('setInteractive', phase === 'playing');
        const figure = new Set(ctx.quarters);
        const inside = ctx.pieces.filter((pl, i) => quartersOf(polygonOf(KINDS[i], pl)).every((k) => figure.has(k))).length;
        p.solved.commands.emit('setText', `${t.solved} ${loadSolved()[ctx.level] ?? 0}`);
        p.status.commands.emit('setText', phase === 'won' ? '' : inside === 0 ? t.start : t.progress.replace('{n}', String(inside)));
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['HINT', 'RESET', 'NEW'] : ['NEW']);
        this.tick();
    }

    protected tick(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
