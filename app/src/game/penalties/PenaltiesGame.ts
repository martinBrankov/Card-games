import { addToLevel } from '../base/GameStorage';
import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { PenaltiesFactory, type PenaltiesComponents } from './PenaltiesFactory';
import type { PenaltiesLogic } from './PenaltiesLogic';
import { DEFAULT_PENALTIES_CONFIG, type PenaltiesConfig } from './config';
import { KICKS, LEVELS, keeperAt, type Outcome } from './rules';
import type { PenaltiesEmitted, PenaltiesPhase } from './types';

export interface PenaltiesCommands {
    restart: void;
}

export interface PenaltiesOutput {
    phase: PenaltiesPhase;
    kick: void;
    goal: { mine: boolean };
    saved: void;
    won: void;
    lost: void;
}

type Emitted<T extends PenaltiesEmitted['type']> = Extract<PenaltiesEmitted, { type: T }>;

const WINS_KEY = 'penalties.wins';
/** The run-up before the bot's kick, ms; the pause on a result before the next turn, ms. */
const RUN_UP_MS = 900;
const RESULT_MS = 1400;

/**
 * „Дузпи“: the goal from behind the spot (`PenaltyGoal`); the player's slide is his kick (the logic decides where it
 * really goes and where the bot keeper gets), his tap is his dive when the bot kicks after its run-up. The field
 * shows the flight and the dive; then the result, then the other turn.
 */
export class PenaltiesGame extends PuzzleGame<PenaltiesConfig, PenaltiesCommands, PenaltiesOutput> {
    private readonly factory: PenaltiesFactory;
    private logic!: PenaltiesLogic;
    /** When the bot kicked (ms) and the player's dive (m, ms). */
    private kickedAt = 0;
    private tapped: { x: number; y: number; at: number } | null = null;
    private waiting: ReturnType<typeof setTimeout> | null = null;
    private note = '';

    constructor(settings: Settings<PenaltiesConfig> | undefined, host: GameHost) {
        super('Penalties', DEFAULT_PENALTIES_CONFIG, settings, host);
        this.factory = new PenaltiesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): PenaltiesComponents {
        return this.parts as PenaltiesComponents;
    }

    protected screen(): PenaltiesComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
        this.shootTurn();
    }

    protected newGame(level: string): void {
        this.clearWait();
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.clearWait();
        this.logic?.destroy();
    }

    private clearWait(): void {
        if (this.waiting) clearTimeout(this.waiting);
        this.waiting = null;
    }

    /** At a table of the server the other player's kick comes later: what this one does now, once per kick. */
    private newKick(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || ctx.shown || ctx.winner) return;
        const kick = `${ctx.turn} ${ctx.player.length} ${ctx.bot.length}`;
        if (kick === this.kick) return;
        this.kick = kick;
        if (ctx.turn === 'shoot') return this.shootTurn();
        const pitch = this.p.pitch;
        pitch.commands.emit('setMode', 'keep');
        pitch.commands.emit('reset');
        pitch.commands.emit('setInteractive', false);
        this.note = this.config.texts.wait;
        this.showState();
    }

    private kick = '';

    private shootTurn(): void {
        if (this.onlineTable && this.logic.snapshot?.context.turn !== 'shoot') return;
        const pitch = this.p.pitch;
        pitch.commands.emit('setMode', 'shoot');
        pitch.commands.emit('reset');
        pitch.commands.emit('setInteractive', true);
        this.note = '';
        this.showState();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.pitch.output.on('shoot'), ({ x, y, power }) => {
            p.pitch.commands.emit('setInteractive', false);
            this.logic.send({ type: 'SHOOT', x, y, power });
        });
        this.listen(p.pitch.output.on('dive'), ({ x, y }) => this.dive(x, y));
        this.listen(p.pitch.output.on('kicked'), () => {
            const plan = this.logic.snapshot!.context.plan;
            if (!plan) return;
            this.kickedAt = Date.now();
            p.pitch.commands.emit('kick', { x: plan.ball.x, y: plan.ball.y, flight: plan.flight });
            this.notify('kick');
        });
        this.listen(p.pitch.output.on('arrived'), () => this.arrived());
        this.listen(p.tools.output.on('action'), (id) => id === 'NEW' && this.newGame(this.level));
        const on = <T extends PenaltiesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.kick = '';
            this.shootTurn();
        });
        on('kick', (e) => {
            if (e.by === 'player') {
                // the player's kick: the flight, the bot keeper's dive (from his reaction on)
                const lv = LEVELS[this.logic.snapshot!.context.level] ?? LEVELS.easy;
                p.pitch.commands.emit('kick', { x: e.ball.x, y: e.ball.y, flight: e.flight });
                p.pitch.commands.emit('keeper', { x: e.keeper.x, y: e.keeper.y, after: lv.reaction, at: e.flight });
                this.notify('kick');
                this.pending = e.outcome;
            } else this.result(e.outcome, false);
        });
        on('aim', (e) => {
            p.pitch.commands.emit('setMode', 'keep');
            p.pitch.commands.emit('reset');
            p.pitch.commands.emit('setInteractive', true);
            this.tapped = null;
            this.kickedAt = 0;
            this.note = '';
            this.showState();
            p.pitch.commands.emit('runUp', { lean: e.plan.lean, ms: RUN_UP_MS });
        });
        on('over', (e) => {
            const score = t.score.replace('{you}', String(e.player)).replace('{them}', String(e.bot));
            const won = e.winner === 'player';
            const extra = won ? t.wins.replace('{n}', String(addToLevel(this.host.storage, WINS_KEY, this.level))) : '';
            this.waiting = setTimeout(() => {
                this.showBanner({ title: won ? t.won : t.lost, subtitle: score + extra, tone: won ? 'success' : 'info' });
                this.notify(won ? 'won' : 'lost');
                this.showState();
            }, 900);
        });
        this.listen(this.logic.state$, () => {
            if (this.onlineTable) this.newKick();
            this.showState();
        });
    }

    private pending: Outcome | null = null;

    /** The player's dive: shown at once, as far as he will get by the time the ball comes. */
    private dive(x: number, y: number): void {
        const ctx = this.logic.snapshot!.context;
        if (ctx.turn !== 'keep' || ctx.shown || this.tapped || !ctx.plan) return;
        this.tapped = { x, y, at: Date.now() };
        const lv = LEVELS[ctx.level] ?? LEVELS.easy;
        const start = this.kickedAt ? (Date.now() - this.kickedAt) / 1000 : 0;
        const reach = keeperAt({ x, y }, Math.max(0, start), ctx.plan.flight, lv.playerSpeed);
        const left = this.kickedAt ? Math.max(0.15, ctx.plan.flight - start) : ctx.plan.flight;
        this.p.pitch.commands.emit('keeper', { x: reach.x, y: reach.y, after: 0, at: left });
        this.p.pitch.commands.emit('setInteractive', false);
    }

    /** The ball is there: the player's kick shows its result; the bot's kick is decided by the dive (or none). */
    private arrived(): void {
        const ctx = this.logic.snapshot!.context;
        if (ctx.turn === 'shoot') {
            if (this.pending) this.result(this.pending, true);
            this.pending = null;
            return;
        }
        this.p.pitch.commands.emit('setInteractive', false);
        if (this.tapped) this.logic.send({ type: 'DIVE', x: this.tapped.x, y: this.tapped.y, start: Math.max(0, (this.tapped.at - this.kickedAt) / 1000) });
        else this.logic.send({ type: 'NO_DIVE' });
    }

    private result(outcome: Outcome, mine: boolean): void {
        const t = this.config.texts;
        if (mine) this.note = outcome === 'goal' ? t.goal : outcome === 'saved' ? t.saved : outcome === 'wide' ? t.wide : outcome === 'over' ? t.over : t.post;
        else this.note = outcome === 'goal' ? t.conceded : outcome === 'saved' ? t.kept : t.missedByThem;
        if (outcome === 'goal') this.notify('goal', { mine });
        else if (outcome === 'saved') this.notify('saved');
        this.showState();
        if (this.logic.snapshot!.context.winner) return;
        this.waiting = setTimeout(() => {
            this.waiting = null;
            this.logic.send({ type: 'NEXT' });
            if (!this.onlineTable && this.logic.snapshot!.context.turn === 'shoot') this.shootTurn();
        }, RESULT_MS);
    }

    /** A row of kicks: ● scored, × missed, · still to come (of the five; more in sudden death). */
    private row(kicks: boolean[]): string {
        const marks: string[] = kicks.map((k) => (k ? '●' : '×'));
        while (marks.length < KICKS) marks.push('·');
        return marks.join(' ');
    }

    private showState(): void {
        const s = this.logic?.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase: PenaltiesPhase = s.hasTag('won') ? 'won' : s.hasTag('lost') ? 'lost' : 'playing';
        this.notify('phase', phase);
        p.you.commands.emit('setText', `${t.you} ${this.row(ctx.player)}`);
        p.them.commands.emit('setText', `${t.opponent} ${this.row(ctx.bot)}`);
        p.status.commands.emit('setText', this.note || (ctx.turn === 'shoot' ? t.shoot : t.keep));
        p.tools.commands.emit('showOnly', phase === 'playing' ? [] : ['NEW']);
    }
}
