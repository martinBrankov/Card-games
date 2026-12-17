import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { BalloonsFactory, type BalloonsComponents } from './BalloonsFactory';
import type { BalloonsLogic } from './BalloonsLogic';
import { DEFAULT_BALLOONS_CONFIG, type BalloonsConfig } from './config';
import type { BalloonsContext, BalloonsEmitted, BalloonsPhase } from './types';

export interface BalloonsCommands {
    restart: void;
}

export interface BalloonsOutput {
    phase: BalloonsPhase;
    popped: void;
    wrong: void;
    roundDone: { stars: number };
}

type Emitted<T extends BalloonsEmitted['type']> = Extract<BalloonsEmitted, { type: T }>;

/**
 * „Балони“: pop the rising balloons – any, only one colour, or numbers in order. This class connects
 * the sky (`BalloonSky`) to `BalloonsLogic`: a clock asks for balloons (SPAWN), taps → TAP, balloons
 * that fly away → ESCAPED; a finished round → every balloon bursts, „Браво!“, then a new round by itself.
 */
export class BalloonsGame extends PuzzleGame<BalloonsConfig, BalloonsCommands, BalloonsOutput> {
    private readonly factory: BalloonsFactory;
    private logic!: BalloonsLogic;
    private clock: ReturnType<typeof setInterval> | null = null;
    private nextTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<BalloonsConfig> | undefined, host: GameHost) {
        super('Balloons', DEFAULT_BALLOONS_CONFIG, settings, host);
        this.factory = new BalloonsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): BalloonsComponents {
        return this.parts as BalloonsComponents;
    }

    protected screen(): BalloonsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.clock = setInterval(() => this.logic.send({ type: 'SPAWN' }), this.config.every);
    }

    protected newGame(level: string): void {
        this.clearTimer();
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.clearTimer();
        if (this.clock) clearInterval(this.clock);
        this.clock = null;
        this.logic?.destroy();
    }

    private clearTimer(): void {
        if (this.nextTimer) clearTimeout(this.nextTimer);
        this.nextTimer = null;
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.sky.output.on('tap'), (id) => this.logic.send({ type: 'TAP', id }));
        this.listen(p.sky.output.on('escaped'), (id) => this.logic.send({ type: 'ESCAPED', id }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends BalloonsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.level = e.level;
            this.hideBanner();
            p.sky.commands.emit('clear');
            p.hint.commands.emit('setText', this.config.texts.hints[e.mode]);
            // a first balloon at once, so the sky is never empty for long
            queueMicrotask(() => this.logic.send({ type: 'SPAWN' }));
        });
        on('spawned', (e) => p.sky.commands.emit('spawn', e.balloon));
        on('popped', (e) => {
            p.sky.commands.emit('pop', e.id);
            this.notify('popped');
        });
        on('wrong', (e) => {
            p.sky.commands.emit('wiggle', e.id);
            this.notify('wrong');
        });
        on('roundDone', (e) => {
            const t = this.config.texts;
            p.sky.commands.emit('popAll');
            this.showBanner({ title: starLine(e.stars), subtitle: t.won, tone: 'success' });
            this.notify('roundDone', { stars: e.stars });
            this.nextTimer = setTimeout(() => {
                this.nextTimer = null;
                this.logic.send({ type: 'NEXT' });
            }, NEXT_ROUND_MS);
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: BalloonsPhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.sky.commands.emit('setGoal', goalOf(s.context));
    }
}

/** What the badge in the sky shows: the colour (or the next number) and how many so far. */
function goalOf(ctx: BalloonsContext): { kind: string | null; label?: string; text: string } {
    const text = `${ctx.count} / ${ctx.goal}`;
    if (ctx.mode === 'color') return { kind: ctx.target, text };
    if (ctx.mode === 'numbers') return { kind: 'yellow', label: String(Math.min(ctx.next, ctx.goal)), text };
    return { kind: 'red', text };
}
