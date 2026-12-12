import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BubblesFactory, type BubblesComponents } from './BubblesFactory';
import type { BubblesLogic } from './BubblesLogic';
import { DEFAULT_BUBBLES_CONFIG, type BubblesConfig } from './config';
import { LEVELS } from './rules';
import type { BubblesEmitted, BubblesPhase, Gone } from './types';

export interface BubblesCommands {
    restart: void;
}

export interface BubblesOutput {
    phase: BubblesPhase;
    fired: void;
    popped: number;
    stuck: void;
    pushed: void;
    won: void;
    over: void;
}

type Emitted<T extends BubblesEmitted['type']> = Extract<BubblesEmitted, { type: T }>;

const BEST_KEY = 'bubbles.best';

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

/**
 * „Балончета“: the finger aims and shoots on the field (`BubbleField`); the logic finds where the bubble sticks and
 * what pops – the field shows the flight first, then the new board with the bursts and falls.
 */
export class BubblesGame extends PuzzleGame<BubblesConfig, BubblesCommands, BubblesOutput> {
    private readonly factory: BubblesFactory;
    private logic!: BubblesLogic;
    /** A shot in the air: the board waits until it lands. */
    private flying: { popped: Gone[]; dropped: Gone[]; pushed: boolean } | null = null;
    private shownBoard: unknown = null;
    private note = '';

    constructor(settings: Settings<BubblesConfig> | undefined, host: GameHost) {
        super('Bubbles', DEFAULT_BUBBLES_CONFIG, settings, host);
        this.factory = new BubblesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BubblesComponents {
        return this.parts as BubblesComponents;
    }

    protected screen(): BubblesComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.flying = null;
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('shoot'), (angle) => !this.flying && this.logic.send({ type: 'SHOOT', angle }));
        this.listen(p.field.output.on('swap'), () => !this.flying && this.logic.send({ type: 'SWAP' }));
        this.listen(p.field.output.on('landed'), () => this.land());
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'SWAP' && !this.flying) this.logic.send({ type: 'SWAP' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends BubblesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.shownBoard = null;
            this.hideBanner();
        });
        on('shot', (e) => {
            this.flying = { popped: e.popped, dropped: e.dropped, pushed: e.pushed };
            p.field.commands.emit('setInteractive', false);
            p.field.commands.emit('fire', { path: e.path, colour: e.colour });
            this.notify('fired');
        });
        on('swapped', () => this.notify('fired'));
        on('won', (e) => {
            const record = this.record(e.score);
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{score}', String(e.score)).replace('{shots}', String(e.shots)) + (record ? t.record : ''), tone: 'success' });
            this.notify('won');
        });
        on('over', (e) => {
            const record = this.record(e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('over');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private record(score: number): boolean {
        const best = loadBest()[this.level] ?? 0;
        if (score <= best) return false;
        saveBest(this.level, score);
        return true;
    }

    /** The shot landed: bursts, falls, then the new board. */
    private land(): void {
        const shot = this.flying;
        this.flying = null;
        if (!shot) return;
        const p = this.p;
        if (shot.popped.length) {
            p.field.commands.emit('burst', shot.popped);
            p.field.commands.emit('fall', shot.dropped);
            this.notify('popped', shot.popped.length + shot.dropped.length);
        } else this.notify('stuck');
        if (shot.pushed) {
            this.note = this.config.texts.rowCame;
            this.notify('pushed');
        }
        this.showState();
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s || this.flying) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: BubblesPhase = s.hasTag('won') ? 'won' : s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        if (ctx.board !== this.shownBoard) {
            this.shownBoard = ctx.board;
            p.field.commands.emit('setBoard', { board: ctx.board, parity: ctx.parity });
        }
        p.field.commands.emit('setLoaded', phase === 'playing' ? { current: ctx.current, next: ctx.next } : { current: -1, next: -1 });
        p.field.commands.emit('setOver', phase === 'over');
        p.field.commands.emit('setInteractive', phase === 'playing');
        p.score.commands.emit('setText', `${t.score} ${ctx.score}`);
        p.best.commands.emit('setText', `${t.best} ${Math.max(loadBest()[ctx.level] ?? 0, ctx.score)}`);
        const note = this.note;
        this.note = '';
        const left = (LEVELS[ctx.level] ?? LEVELS.easy).every - ctx.misses;
        p.status.commands.emit('setText', phase !== 'playing' ? '' : note || (ctx.shots === 0 ? t.start : t.untilRow.replace('{n}', String(left))));
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['SWAP', 'NEW'] : ['NEW']);
    }
}
