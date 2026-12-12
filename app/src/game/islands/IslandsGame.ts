import type { IslandState, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame, clock } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { IslandsFactory, type IslandsComponents } from './IslandsFactory';
import type { IslandsLogic } from './IslandsLogic';
import { DEFAULT_ISLANDS_CONFIG, type IslandsConfig } from './config';
import type { IslandsContext, IslandsEmitted, IslandsPhase } from './types';

export interface IslandsCommands {
    restart: void;
}

export interface IslandsOutput {
    phase: IslandsPhase;
    built: void;
    blocked: void;
    won: void;
}

type Emitted<T extends IslandsEmitted['type']> = Extract<IslandsEmitted, { type: T }>;

/** „Мостове между острови“: taps and slides on the sea (`IslandBoard`) build bridges; the logic checks the islands. */
export class IslandsGame extends PuzzleGame<IslandsConfig, IslandsCommands, IslandsOutput> {
    private readonly factory: IslandsFactory;
    private logic!: IslandsLogic;
    private shownIslands: unknown = null;
    private note = '';

    constructor(settings: Settings<IslandsConfig> | undefined, host: GameHost) {
        super('Islands', DEFAULT_ISLANDS_CONFIG, settings, host);
        this.factory = new IslandsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): IslandsComponents {
        return this.parts as IslandsComponents;
    }

    private get ctx(): IslandsContext | undefined {
        return this.logic?.snapshot?.context;
    }

    protected screen(): IslandsComponents {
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
        this.listen(p.board.output.on('tap'), (cell) => this.logic.send({ type: 'TAP', cell }));
        this.listen(p.board.output.on('swipe'), ({ cell, dir }) => this.logic.send({ type: 'SWIPE', cell, dir }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'RESET') this.logic.send({ type: 'RESET' });
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends IslandsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('built', () => this.notify('built'));
        on('blocked', () => {
            this.note = t.blocked;
            this.notify('blocked');
        });
        on('won', (e) => {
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
        const phase: IslandsPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.islands !== this.shownIslands) {
            this.shownIslands = ctx.islands;
            p.board.commands.emit('setSize', ctx.size);
            p.board.commands.emit('setIslands', ctx.islands.map((i) => ({ cell: i.cell, n: i.n })));
        }
        const counts = ctx.islands.map(() => 0);
        const bridges: { a: number; b: number; count: number }[] = [];
        ctx.edges.forEach((e, i) => {
            if (!ctx.bridges[i]) return;
            counts[e.a] += ctx.bridges[i];
            counts[e.b] += ctx.bridges[i];
            bridges.push({ a: ctx.islands[e.a].cell, b: ctx.islands[e.b].cell, count: ctx.bridges[i] });
        });
        const states: IslandState[] = counts.map((n, i) => (n === ctx.islands[i].n ? 'done' : n > ctx.islands[i].n ? 'over' : 'open'));
        p.board.commands.emit('setBridges', bridges);
        p.board.commands.emit('setStates', states);
        p.board.commands.emit('setSelected', ctx.selected >= 0 ? ctx.islands[ctx.selected].cell : -1);
        p.board.commands.emit('setInteractive', phase === 'playing');
        const done = states.filter((x) => x === 'done').length;
        const left = ctx.islands.length - done;
        p.done.commands.emit('setText', `${t.done} ${done}/${ctx.islands.length}`);
        const note = this.note;
        this.note = '';
        const status =
            phase === 'won' ? ''
            : note ? note
            : ctx.selected >= 0 ? t.picked
            : ctx.moves === 0 ? t.start
            : left === 0 ? t.apart
            : t.left.replace('{n}', String(left));
        p.status.commands.emit('setText', status);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['UNDO', 'RESET', 'HINT', 'NEW'] : ['NEW']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.tools.commands.emit('setEnabled', { id: 'RESET', enabled: ctx.bridges.some((b) => b > 0) });
        this.tick();
    }

    protected tick(): void {
        const ctx = this.ctx;
        if (!ctx) return;
        this.p.time.commands.emit('setText', `${this.config.texts.time} ${clock((ctx.finishedAt ?? Date.now()) - ctx.startedAt)}`);
    }
}
