import type { GridCell, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BullsCowsFactory, type BullsCowsComponents } from './BullsCowsFactory';
import type { BullsCowsLogic } from './BullsCowsLogic';
import { DEFAULT_BULLS_COWS_CONFIG, type BullsCowsConfig } from './config';
import type { BullsCowsContext, BullsCowsEmitted, BullsCowsPhase } from './types';

export interface BullsCowsCommands {
    restart: void;
}

export interface BullsCowsOutput {
    phase: BullsCowsPhase;
    typed: void;
    guessed: { bulls: number; cows: number };
    denied: void;
    over: { result: string };
}

type Emitted<T extends BullsCowsEmitted['type']> = Extract<BullsCowsEmitted, { type: T }>;

const BEST_KEY = 'bulls-cows.best';
/** Cell colours: a typed digit, bulls, cows, a won row. */
const COLORS = { typing: 0xf3e2a8, bulls: 0xe2c983, cows: 0xbfd8cc, won: 0xf0c96e, ink: 0x2b1a0a, empty: 0x8a7a5a } as const;

function loadBest(level: string): number | null {
    try {
        const all = JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
        return typeof all[level] === 'number' ? all[level] : null;
    } catch {
        return null;
    }
}

function saveBest(level: string, tries: number): void {
    try {
        const all = JSON.parse(globalThis.localStorage?.getItem(BEST_KEY) ?? '{}') as Record<string, number>;
        if (typeof all[level] === 'number' && all[level] <= tries) return;
        globalThis.localStorage?.setItem(BEST_KEY, JSON.stringify({ ...all, [level]: tries }));
    } catch {
        // no storage
    }
}

/**
 * „Бикове и крави“: guess the phone's secret of 3 / 4 / 5 different digits. The grid has a row per try –
 * the guess and its bulls / cows – and the row being typed; the digit keys type (a digit once), „Провери“
 * scores. The best result per level is kept on the device.
 */
export class BullsCowsGame extends PuzzleGame<BullsCowsConfig, BullsCowsCommands, BullsCowsOutput> {
    private readonly factory: BullsCowsFactory;
    private logic!: BullsCowsLogic;
    private shownLevel = '';

    constructor(settings: Settings<BullsCowsConfig> | undefined, host: GameHost) {
        super('BullsCows', DEFAULT_BULLS_COWS_CONFIG, settings, host);
        this.factory = new BullsCowsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BullsCowsComponents {
        return this.parts as BullsCowsComponents;
    }

    protected screen(): BullsCowsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.shownLevel = level;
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
        const typeDigit = (digit: string) => this.logic.send({ type: 'KEY', digit });
        this.listen(p.keysTop.output.on('action'), typeDigit);
        this.listen(p.keysBottom.output.on('action'), typeDigit);
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'BACK') this.logic.send({ type: 'BACK' });
            if (id === 'GUESS') this.logic.send({ type: 'GUESS' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends BullsCowsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            if (e.level !== this.shownLevel) {
                this.shownLevel = e.level;
                p.grid.commands.emit('setSize', this.factory.gridSize(e.level));
                this.relayout();
            }
        });
        on('typed', () => this.notify('typed'));
        on('guessed', (e) => {
            const row = e.tries - 1;
            const cols = this.logic.snapshot?.context.digits ?? 4;
            p.grid.commands.emit('flash', Array.from({ length: cols + 2 }, (_, i) => row * (cols + 2) + i));
            this.notify('guessed', { bulls: e.bulls, cows: e.cows });
        });
        on('denied', (e) => {
            const digits = this.logic.snapshot?.context.digits ?? 4;
            p.status.commands.emit('setText', (e.reason === 'short' ? t.short : t.repeat).replace('{digits}', String(digits)));
            p.grid.commands.emit('shake');
            this.notify('denied');
        });
        on('over', (e) => {
            if (e.result === 'won') saveBest(this.level, e.tries);
            this.showBanner(e.result === 'won' ? { title: t.won.replace('{tries}', String(e.tries)), tone: 'success' } : { title: t.lost, subtitle: t.secret.replace('{secret}', e.secret), tone: 'danger' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Every row of the grid: the tries so far, the row being typed, the empty ones. */
    private cells(ctx: BullsCowsContext): GridCell[] {
        const t = this.config.texts;
        const cols = ctx.digits + 2;
        const cells: GridCell[] = [];
        for (let row = 0; row < ctx.tries; row++) {
            const g = ctx.guesses[row];
            if (g) {
                const won = g.bulls === ctx.digits;
                for (const d of g.guess) cells.push({ text: d, color: COLORS.ink, fill: won ? COLORS.won : undefined });
                cells.push({ text: `${g.bulls}${t.bull}`, color: COLORS.ink, fill: COLORS.bulls });
                cells.push({ text: `${g.cows}${t.cow}`, color: COLORS.ink, fill: COLORS.cows });
            } else if (row === ctx.guesses.length && !ctx.result) {
                for (let i = 0; i < ctx.digits; i++) cells.push({ text: ctx.entry[i] ?? '', color: COLORS.ink, fill: COLORS.typing });
                cells.push({}, {});
            } else for (let i = 0; i < cols; i++) cells.push({});
        }
        return cells;
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: BullsCowsPhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        p.grid.commands.emit('setCells', this.cells(ctx));
        const shown = Math.min(ctx.guesses.length + (ctx.result ? 0 : 1), ctx.tries);
        p.tries.commands.emit('setText', `${t.tries} ${shown}/${ctx.tries}`);
        const best = loadBest(ctx.level);
        p.best.commands.emit('setText', `${t.best} ${best ?? '—'}`);
        if (phase === 'playing') {
            const digits = String(ctx.digits);
            p.status.asHint(t.type.replace('{digits}', digits));
            p.status.commands.emit('setText', ctx.entry ? t.typing.replace('{n}', String(ctx.entry.length)).replace('{digits}', digits) : t.type.replace('{digits}', digits));
        } else p.status.commands.emit('setText', ctx.result === 'lost' ? t.secret.replace('{secret}', ctx.secret) : t.won.replace('{tries}', String(ctx.guesses.length)));
        for (const bar of [p.keysTop, p.keysBottom])
            for (const d of '0123456789') bar.commands.emit('setEnabled', { id: d, enabled: phase === 'playing' && !ctx.entry.includes(d) && ctx.entry.length < ctx.digits });
        p.actions.commands.emit('showOnly', phase === 'playing' ? ['BACK', 'GUESS'] : ['NEW']);
        p.actions.commands.emit('setEnabled', { id: 'BACK', enabled: ctx.entry.length > 0 });
        p.actions.commands.emit('setEnabled', { id: 'GUESS', enabled: ctx.entry.length === ctx.digits });
    }
}
