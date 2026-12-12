import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { SnakeFactory, type SnakeComponents } from './SnakeFactory';
import type { SnakeLogic } from './SnakeLogic';
import { DEFAULT_SNAKE_CONFIG, type SnakeConfig } from './config';
import { COLS, LEVELS, ROWS, speedOf, stepMs, type Dir } from './rules';
import type { SnakeEmitted, SnakePhase } from './types';

export interface SnakeCommands {
    restart: void;
}

export interface SnakeOutput {
    phase: SnakePhase;
    ate: void;
    gem: void;
    crashed: void;
}

type Emitted<T extends SnakeEmitted['type']> = Extract<SnakeEmitted, { type: T }>;

const BEST_KEY = 'snake.best';
/** The clock's resolution, ms. */
const CLOCK_MS = 30;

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

const pageHidden = () => (globalThis as { document?: { hidden?: boolean } }).document?.hidden === true;
const ARROWS: Record<string, Dir> = { LEFT: 'left', UP: 'up', DOWN: 'down', RIGHT: 'right' };

/**
 * „Змия“: the game's own clock sends the steps by real elapsed time (paused while a dialog is open or the page is
 * hidden); slides on the field (`SnakeField`) and the arrows turn the snake.
 */
export class SnakeGame extends PuzzleGame<SnakeConfig, SnakeCommands, SnakeOutput> {
    private readonly factory: SnakeFactory;
    private logic!: SnakeLogic;
    private clock: ReturnType<typeof setInterval> | null = null;
    private waited = 0;
    private lastBeat = Date.now();
    private shownLevel = '';
    private note = '';

    constructor(settings: Settings<SnakeConfig> | undefined, host: GameHost) {
        super('Snake', DEFAULT_SNAKE_CONFIG, settings, host);
        this.factory = new SnakeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SnakeComponents {
        return this.parts as SnakeComponents;
    }

    protected screen(): SnakeComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.lastBeat = Date.now();
        this.clock = setInterval(() => this.beat(), CLOCK_MS);
    }

    protected newGame(level: string): void {
        this.waited = 0;
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        if (this.clock) clearInterval(this.clock);
        this.clock = null;
        this.logic?.destroy();
    }

    /** The clock: a step whenever the speed's time has passed (real time). */
    private beat(): void {
        const now = Date.now();
        const passed = Math.min(400, now - this.lastBeat);
        this.lastBeat = now;
        const s = this.logic?.snapshot;
        if (!s || !s.hasTag('playing') || s.context.waiting || this.dialogOpen || pageHidden()) return;
        this.waited += passed;
        if (this.waited < stepMs(s.context.level, s.context.eaten)) return;
        this.waited = 0;
        this.logic.send({ type: 'TICK' });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.field.output.on('swipe'), (dir) => this.logic.send({ type: 'TURN', dir }));
        this.listen(p.pad.output.on('action'), (id) => {
            if (ARROWS[id]) this.logic.send({ type: 'TURN', dir: ARROWS[id] });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends SnakeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('ate', () => this.notify('ate'));
        on('gem', () => {
            this.note = t.gem;
            this.notify('gem');
        });
        on('crashed', (e) => {
            const best = loadBest()[this.level] ?? 0;
            const record = e.score > best;
            if (record) saveBest(this.level, e.score);
            this.showBanner({ title: t.over, subtitle: t.overDetails.replace('{score}', String(e.score)).replace('{eaten}', String(e.eaten)) + (record ? t.record : ''), tone: record ? 'success' : 'info' });
            this.notify('crashed');
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: SnakePhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        if (ctx.level !== this.shownLevel) {
            this.shownLevel = ctx.level;
            p.field.commands.emit('setSize', { cols: COLS, rows: ROWS, wrap: (LEVELS[ctx.level] ?? LEVELS.easy).wrap });
        }
        p.field.commands.emit('setState', { snake: ctx.snake, dir: ctx.turns[0] ?? ctx.dir, food: ctx.food, gem: ctx.gem?.cell ?? -1, stones: ctx.stones });
        p.field.commands.emit('setOver', phase === 'over');
        p.field.commands.emit('setInteractive', phase === 'playing');
        p.score.commands.emit('setText', `${t.score} ${ctx.score}`);
        p.best.commands.emit('setText', `${t.best} ${Math.max(loadBest()[ctx.level] ?? 0, ctx.score)}`);
        if (ctx.gem === null && this.note === t.gem) this.note = '';
        const status = phase === 'over' ? '' : ctx.waiting ? t.start : this.note || t.status.replace('{length}', String(ctx.snake.length)).replace('{speed}', String(speedOf(ctx.eaten)));
        p.status.commands.emit('setText', status);
        p.pad.commands.emit('showOnly', phase === 'playing' ? ['LEFT', 'UP', 'DOWN', 'RIGHT'] : ['NEW']);
    }
}
