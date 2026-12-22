import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { chips, loadBank, saveBank, times } from '../casino-kit/bank';
import { CasinoMinesFactory, type CasinoMinesComponents } from './CasinoMinesFactory';
import type { CasinoMinesLogic } from './CasinoMinesLogic';
import { DEFAULT_CASINO_MINES_CONFIG, type CasinoMinesConfig } from './config';
import { MINE_COUNTS, maxMines, winNow } from './moves';
import { SIZE, multiplier, placeMines } from './rules';
import type { CasinoMinesContext, CasinoMinesEmitted, CasinoMinesPhase } from './types';

export interface CasinoMinesCommands {
    restart: void;
}

export interface CasinoMinesOutput {
    phase: CasinoMinesPhase;
    started: void;
    safe: void;
    exploded: void;
    cashed: { win: number };
    denied: void;
}

type Emitted<T extends CasinoMinesEmitted['type']> = Extract<CasinoMinesEmitted, { type: T }>;

const BANK_KEY = 'mines.bank';
/** A win of this many bets is big (a banner). */
const BIG = 10;
const LEVEL_MINES: Record<string, number> = { three: 3, five: 5, ten: 10 };
/** A safe tile shows a gem. */
const GEM: GridCell = { icon: 'gem', raised: false };

/**
 * „Мини“ (the casino game): bet, then open tiles of a configurable square field – every safe one raises the multiplier, a mine
 * loses the bet; „Вземи“ banks the bet × the multiplier. The mines are placed by the game when a round starts.
 */
export class CasinoMinesGame extends PuzzleGame<CasinoMinesConfig, CasinoMinesCommands, CasinoMinesOutput> {
    private readonly factory: CasinoMinesFactory;
    private logic!: CasinoMinesLogic;

    constructor(settings: Settings<CasinoMinesConfig> | undefined, host: GameHost) {
        super('CasinoMines', DEFAULT_CASINO_MINES_CONFIG, settings, host);
        this.factory = new CasinoMinesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): CasinoMinesComponents {
        return this.parts as CasinoMinesComponents;
    }

    protected screen(): CasinoMinesComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ balance: loadBank(this.host.storage, BANK_KEY), mineCount: LEVEL_MINES[level] ?? MINE_COUNTS[0] });
        this.coverAll();
        this.p.result.commands.emit('setText', this.config.texts.idle);
        this.showState();
    }

    protected newGame(level: string): void {
        if (this.ctx?.playing) return;
        this.logic.send({ type: 'SET_MINES', count: Math.min(maxMines(this.ctx?.size ?? SIZE), LEVEL_MINES[level] ?? MINE_COUNTS[0]) });
        this.coverAll();
        this.p.result.commands.emit('setText', this.config.texts.idle);
        this.showState();
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private coverAll(): void {
        const size = this.ctx?.size ?? SIZE;
        this.p.grid.commands.emit('setSize', { rows: size, cols: size, cell: 310 / size });
        this.p.grid.commands.emit('setCells', Array.from({ length: size ** 2 }, () => ({ raised: true })));
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('tap'), (index) => this.logic.send({ type: 'OPEN', index }));
        this.listen(p.field.output.on('action'), id => {
            const c = this.ctx;
            if (!c || c.playing) return;
            const size = id === 'SIZE' ? (c.size === 9 ? 3 : c.size + 1) : c.size;
            const count = Math.min(maxMines(size), Math.max(1, c.mineCount + (id === 'MORE' ? 1 : id === 'LESS' ? -1 : 0)));
            this.logic.send({ type: 'SET_MINES', size, count });
            this.coverAll();
            p.result.commands.emit('setText', t.idle);
        });
        this.listen(p.bets.output.on('action'), (id) => {
            if (id === 'BET_DOWN' || id === 'BET_UP') this.logic.send({ type: 'BET_STEP', step: id === 'BET_UP' ? 1 : -1 });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'PLAY') this.logic.send({ type: 'START', mines: placeMines(this.logic.snapshot?.context.mineCount ?? 3, Math.random, (this.ctx?.size ?? SIZE) ** 2) });
            if (id === 'CASH' || id === 'REFILL') this.logic.send({ type: id });
        });
        const on = <T extends CasinoMinesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.showWager(this.logic.snapshot?.context.bet ?? 0);
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
            this.coverAll();
            p.result.commands.emit('setText', t.playing.replace('{next}', times(this.nextMultiplier())));
            this.notify('started');
        });
        on('opened', (e) => {
            p.grid.commands.emit('updateCells', [{ index: e.index, cell: GEM }]);
            p.grid.commands.emit('flash', [e.index]);
            p.result.commands.emit('setText', t.safe.replace('{x}', times(e.multiplier)).replace('{next}', times(this.nextMultiplier())));
            this.notify('safe');
        });
        on('exploded', (e) => {
            this.reveal(e.mines, e.index);
            p.grid.commands.emit('shake');
            p.result.commands.emit('setText', t.exploded);
            this.notify('exploded');
        });
        on('cashed', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.reveal(e.mines, null);
            const ctx = this.logic.snapshot?.context;
            const x = ctx ? multiplier(ctx.opened.length, ctx.mineCount, ctx.size ** 2) : 1;
            p.result.commands.emit('setText', e.cleared ? t.cleared : t.cashed.replace('{n}', chips(e.win)).replace('{x}', times(x)));
            if (ctx && e.win >= ctx.bet * BIG) this.showBanner({ title: t.bigWin, subtitle: `+${chips(e.win)}`, tone: 'success' });
            this.notify('cashed', { win: e.win });
        });
        on('denied', () => {
            p.result.commands.emit('setText', t.denied);
            this.notify('denied');
        });
        on('broke', () => this.showBanner({ title: t.broke, subtitle: t.brokeDetails, tone: 'warning' }));
        on('refilled', (e) => {
            saveBank(this.host.storage, BANK_KEY, e.balance);
            this.hideBanner();
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private get ctx(): CasinoMinesContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    private nextMultiplier(): number {
        const ctx = this.ctx;
        return ctx ? multiplier(ctx.opened.length + 1, ctx.mineCount, ctx.size ** 2) : 1;
    }

    /** The end of a round: the mines show (the one that went off red), the other tiles stay as they are. */
    private reveal(mines: readonly number[], hit: number | null): void {
        this.p.grid.commands.emit('updateCells', mines.map((index) => ({ index, cell: { raised: false, icon: index === hit ? 'mineHit' : 'mine' } satisfies GridCell })));
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const p = this.p;
        const t = this.config.texts;
        const phase: CasinoMinesPhase = s.hasTag('playing') ? 'playing' : s.hasTag('broke') ? 'broke' : 'idle';
        this.notify('phase', phase);
        p.field.commands.emit('setLabel', { id: 'SIZE', label: `${ctx.size}×${ctx.size}` });
        p.field.commands.emit('setLabel', { id: 'COUNT', label: `${ctx.mineCount} / ${maxMines(ctx.size)}` });
        for (const id of ['SIZE', 'MORE', 'LESS', 'COUNT']) p.field.commands.emit('setEnabled', { id, enabled: !ctx.playing && id !== 'COUNT' && (id !== 'LESS' || ctx.mineCount > 1) && (id !== 'MORE' || ctx.mineCount < maxMines(ctx.size)) });
        p.bank.commands.emit('setBank', ctx.balance);
        p.bank.commands.emit('setText', `${t.bank} ${chips(ctx.balance)}`);
        const win = phase === 'playing' ? winNow(ctx) : (ctx.lastWin ?? 0);
        p.win.commands.emit('setText', `${t.win} ${chips(win)}`);
        p.bets.commands.emit('setLabel', { id: 'BET', label: `${t.bet} ${chips(ctx.bet)}` });
        for (const id of ['BET_DOWN', 'BET_UP']) p.bets.commands.emit('setEnabled', { id, enabled: phase !== 'playing' });
        p.actions.commands.emit('showOnly', phase === 'playing' ? ['CASH'] : phase === 'broke' ? ['REFILL'] : ['PLAY']);
        p.actions.commands.emit('setLabel', { id: 'CASH', label: t.cash.replace('{n}', chips(winNow(ctx))) });
        p.actions.commands.emit('setEnabled', { id: 'CASH', enabled: ctx.opened.length > 0 });
        p.grid.commands.emit('setInteractive', phase === 'playing');
    }
}
