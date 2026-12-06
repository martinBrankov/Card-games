import type { GemStage, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { JewelsFactory, type JewelsComponents } from './JewelsFactory';
import type { JewelsLogic } from './JewelsLogic';
import { DEFAULT_JEWELS_CONFIG, type JewelsConfig } from './config';
import { findMove } from './rules';
import type { JewelsContext, JewelsEmitted, JewelsPhase } from './types';

export interface JewelsCommands {
    restart: void;
}

export interface JewelsOutput {
    phase: JewelsPhase;
    swapped: { chains: number };
    rejected: void;
    won: { level: number };
    lost: void;
}

type Emitted<T extends JewelsEmitted['type']> = Extract<JewelsEmitted, { type: T }>;

/**
 * „Скъпоценности“ (match three): swap neighbouring gems to make lines of three or more, reach the
 * level's score within its moves. This class connects the `GemBoard` and the buttons to `JewelsLogic`.
 * The board animates every swap (bursts, falls, new gems, points); while it plays, taps are off and the
 * counters, the end of a level and a reshuffle wait for its `played`, so what you read matches what you see.
 */
export class JewelsGame extends PuzzleGame<JewelsConfig, JewelsCommands, JewelsOutput> {
    private readonly factory: JewelsFactory;
    private logic!: JewelsLogic;
    /** What waits for the board's animation to finish. */
    private afterPlay: (() => void)[] = [];
    private playing = false;
    /** The counters as shown (they follow the animation). */
    private shown: Pick<JewelsContext, 'level' | 'score' | 'target' | 'movesLeft'> = { level: 1, score: 0, target: 0, movesLeft: 0 };

    constructor(settings: Settings<JewelsConfig> | undefined, host: GameHost) {
        super('Jewels', DEFAULT_JEWELS_CONFIG, settings, host);
        this.factory = new JewelsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): JewelsComponents {
        return this.parts as JewelsComponents;
    }

    protected screen(): JewelsComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level: Math.max(1, Number(level) || 1) });
    }

    protected newGame(): void {
        this.logic.send({ type: 'NEW_GAME' });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private phase(): JewelsPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playing', 'won', 'lost'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('swap'), ({ a, b }) => {
            if (this.playing || this.phase() !== 'playing') return;
            p.board.commands.emit('setHint', []);
            this.logic.send({ type: 'SWAP', a, b });
        });
        this.listen(p.board.output.on('played'), () => this.played());
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'HINT') {
                const move = findMove(this.logic.snapshot?.context.board ?? []);
                if (move && !this.playing) p.board.commands.emit('setHint', move);
            }
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
            if (id === 'RETRY') this.logic.send({ type: 'RETRY' });
        });
        const on = <T extends JewelsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            this.hideBanner();
            this.afterPlay = [];
            this.playing = false;
            p.board.commands.emit('setHint', []);
            p.board.commands.emit('setGems', e.board);
            this.shown = { level: e.level, score: 0, target: e.target, movesLeft: e.moves };
            this.showCounters();
        });
        on('swapped', (e) => {
            const ctx = this.logic.snapshot?.context;
            this.play([{ swap: [e.a, e.b] }, ...e.stages], () => {
                if (ctx) this.shown = { level: ctx.level, score: ctx.score, target: ctx.target, movesLeft: ctx.movesLeft };
                this.showCounters();
                if (e.chains > 1 && this.phase() === 'playing') this.showBanner({ title: t.cascade.replace('{chains}', String(e.chains)), tone: 'info' });
            });
            this.notify('swapped', { chains: e.chains });
        });
        on('rejected', (e) => {
            this.play([{ swap: [e.a, e.b], back: true }]);
            this.notify('rejected');
        });
        on('shuffled', (e) =>
            this.afterPlay.push(() => {
                p.board.commands.emit('setGems', e.board);
                this.showBanner({ title: t.shuffled, tone: 'warning' });
            }),
        );
        on('won', (e) =>
            this.afterPlay.push(() => {
                this.showBanner({ title: t.won.replace('{level}', String(e.level)), subtitle: t.wonDetails.replace('{score}', String(e.score)), tone: 'success' });
                this.notify('won', { level: e.level });
            }),
        );
        on('lost', (e) =>
            this.afterPlay.push(() => {
                const target = this.logic.snapshot?.context.target ?? 0;
                this.showBanner({ title: t.lost, subtitle: t.lostDetails.replace('{score}', String(e.score)).replace('{target}', String(target)), tone: 'danger' });
                this.notify('lost');
            }),
        );
        this.listen(this.logic.state$, () => this.showButtons());
    }

    /** Plays stages on the board; `then` (and whatever else waits) runs when they are done. */
    private play(stages: GemStage[], then?: () => void): void {
        this.playing = true;
        this.p.board.commands.emit('setInteractive', false);
        if (then) this.afterPlay.unshift(then);
        this.p.board.commands.emit('play', stages);
    }

    private played(): void {
        this.playing = false;
        const waiting = this.afterPlay;
        this.afterPlay = [];
        for (const run of waiting) run();
        this.showButtons();
    }

    private showCounters(): void {
        const t = this.config.texts;
        const s = this.shown;
        this.p.levelPlate.commands.emit('setText', `${t.level} ${s.level}`);
        this.p.score.commands.emit('setText', `${s.score} / ${s.target}`);
        this.p.moves.commands.emit('setText', `${t.moves} ${s.movesLeft}`);
    }

    private showButtons(): void {
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        if (this.playing) return;
        const p = this.p;
        p.tools.commands.emit('showOnly', phase === 'won' ? ['NEXT'] : phase === 'lost' ? ['RETRY'] : ['HINT']);
        p.board.commands.emit('setInteractive', phase === 'playing');
        this.relayout();
    }
}
