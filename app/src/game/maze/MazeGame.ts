import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { NEXT_ROUND_MS, starLine } from '../kids-kit/KidsKit';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { destinations, starsFor } from './rules';
import { MazeFactory, type MazeComponents } from './MazeFactory';
import type { MazeLogic } from './MazeLogic';
import { DEFAULT_MAZE_CONFIG, type MazeConfig } from './config';
import type { MazeEmitted, MazePhase } from './types';

export interface MazeCommands {
    restart: void;
}

export interface MazeOutput {
    phase: MazePhase;
    step: void;
    bump: void;
    done: { stars: number };
}

type Emitted<T extends MazeEmitted['type']> = Extract<MazeEmitted, { type: T }>;

/**
 * „Лабиринт“: a garden maze for small children. This class connects the maze (`MazeBoard`) to `MazeLogic`: the
 * finger's cell → MOVE, the logic's answer → the trail (the animal glides) or a bump; the star reached → „Браво!“
 * with stars and confetti, then the next maze by itself.
 */
export class MazeGame extends PuzzleGame<MazeConfig, MazeCommands, MazeOutput> {
    private readonly factory: MazeFactory;
    private logic!: MazeLogic;
    private wait: ReturnType<typeof setTimeout> | null = null;

    constructor(settings: Settings<MazeConfig> | undefined, host: GameHost) {
        super('Maze', DEFAULT_MAZE_CONFIG, settings, host);
        this.factory = new MazeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): MazeComponents {
        return this.parts as MazeComponents;
    }

    protected screen(): MazeComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level });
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
        if (this.wait) clearTimeout(this.wait);
        this.wait = null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.maze.output.on('reach'), (cell) => this.logic.send({ type: 'MOVE', cell }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends MazeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const showChoices = () => {
            const c = this.logic.snapshot!.context;
            p.maze.commands.emit('setTargets', destinations(c.walls, c.cols, c.trail[c.trail.length - 1], c.goal));
        };
        on('started', (e) => {
            this.level = e.level;
            this.clearWait();
            this.hideBanner();
            const c = this.logic.snapshot!.context;
            const art = this.factory.pictures(c.hero);
            p.maze.commands.emit('setMaze', { cols: c.cols, rows: c.rows, walls: c.walls, goal: c.goal, hero: art.hero, goalImage: art.goal });
            showChoices();
        });
        on('moved', (e) => {
            p.maze.commands.emit('setTrail', e.trail);
            this.notify('step');
        });
        on('blocked', () => {
            p.maze.commands.emit('bump');
            this.notify('bump');
        });
        this.listen(p.maze.output.on('arrived'), () => {
            const c = this.logic.snapshot!.context;
            if (!c.done) return showChoices();
            const stars = starsFor(c.steps, c.best);
            this.showReplay(true);
            p.maze.commands.emit('celebrate');
            this.showBanner({ title: starLine(stars), subtitle: t.won, tone: 'success' });
            this.notify('done', { stars });
            this.clearWait();
            this.wait = setTimeout(() => {
                this.wait = null;
                this.host.levelBreak?.();
                this.logic.send({ type: 'NEXT' });
            }, NEXT_ROUND_MS);
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const phase: MazePhase = s.hasTag('done') ? 'done' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'done', this.p.tools);
        this.p.stars.commands.emit('setText', String(s.context.wins));
        this.p.maze.commands.emit('setInteractive', phase === 'playing');
    }
}
