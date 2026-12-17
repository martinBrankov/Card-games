import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { FifteenFactory, type FifteenComponents } from './FifteenFactory';
import type { FifteenLogic } from './FifteenLogic';
import { DEFAULT_FIFTEEN_CONFIG, type FifteenConfig } from './config';
import type { FifteenEmitted, FifteenPhase } from './types';

export interface FifteenCommands {
    restart: void;
}

export interface FifteenOutput {
    phase: FifteenPhase;
    slid: { moved: number };
    blocked: void;
    won: { moves: number; time: number };
}

type Emitted<T extends FifteenEmitted['type']> = Extract<FifteenEmitted, { type: T }>;

/**
 * „Пъзел 15“: slide the numbered tiles into order. A tap on a tile in the empty place's row or column
 * slides it (and those between) towards the empty place. This class connects the board
 * (`SlidingBoard`) to `FifteenLogic`: taps → SLIDE, the logic's boards → the tiles, counters, the end.
 */
export class FifteenGame extends PuzzleGame<FifteenConfig, FifteenCommands, FifteenOutput> {
    private readonly factory: FifteenFactory;
    private logic!: FifteenLogic;

    constructor(settings: Settings<FifteenConfig> | undefined, host: GameHost) {
        super('Fifteen', DEFAULT_FIFTEEN_CONFIG, settings, host);
        this.factory = new FifteenFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): FifteenComponents {
        return this.parts as FifteenComponents;
    }

    protected screen(): FifteenComponents {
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
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('tap'), (place) => this.logic.send({ type: 'SLIDE', place }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends FifteenEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            p.board.commands.emit('setSize', { size: e.size, tile: this.config.tiles[e.size] ?? 75 });
            p.board.commands.emit('setTiles', e.tiles);
            this.relayout();
        });
        on('slid', (e) => {
            p.board.commands.emit('setTiles', e.tiles);
            this.notify('slid', { moved: e.moved });
        });
        on('blocked', () => this.notify('blocked'));
        on('won', (e) => {
            const t = this.config.texts;
            p.board.commands.emit('celebrate');
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{moves}', String(e.moves)).replace('{time}', clock(e.time)), tone: 'success' });
            this.notify('won', { moves: e.moves, time: e.time });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: FifteenPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'won', this.p.tools);
        this.p.moves.commands.emit('setText', `${this.config.texts.moves} ${s.context.moves}`);
        this.p.board.commands.emit('setInteractive', phase === 'playing');
        this.tick();
    }

    protected tick(): void {
        const ctx = this.logic?.snapshot?.context;
        if (!ctx) return;
        const ms = ctx.startedAt === null ? 0 : (ctx.finishedAt ?? Date.now()) - ctx.startedAt;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock(ms)}`);
    }
}
