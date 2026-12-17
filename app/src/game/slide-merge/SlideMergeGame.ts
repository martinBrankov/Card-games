import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { SlideMergeFactory, type SlideMergeComponents } from './SlideMergeFactory';
import type { SlideMergeLogic } from './SlideMergeLogic';
import { DEFAULT_SLIDE_MERGE_CONFIG, type SlideMergeConfig } from './config';
import { saveOf, type SavedSlideMerge } from './moves';
import { SIZES, VANISH_POINTS, topLevel, worth } from './rules';
import type { SlideMergeEmitted, SlideMergePhase } from './types';

export interface SlideMergeCommands {
    restart: void;
}

export interface SlideMergeOutput {
    phase: SlideMergePhase;
    /** A swipe moved the treasures; how many merges it made. */
    slid: { merges: number };
    /** The largest treasure this swipe made. */
    merged: { level: number };
    blocked: void;
    reached: { level: number };
    over: { score: number; record: boolean };
}

type Emitted<T extends SlideMergeEmitted['type']> = Extract<SlideMergeEmitted, { type: T }>;

const SAVE_KEY = 'slide-merge.game';
const bestKey = (level: string) => `slide-merge.best.${level}`;

function read(key: string): string | null {
    try {
        return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
        return null;
    }
}

function write(key: string, value: string | null): void {
    try {
        if (value === null) globalThis.localStorage?.removeItem(key);
        else globalThis.localStorage?.setItem(key, value);
    } catch {
        // no storage: it lasts this visit
    }
}

function loadSaved(): SavedSlideMerge | null {
    try {
        const saved = JSON.parse(read(SAVE_KEY) ?? 'null') as SavedSlideMerge | null;
        return saved && SIZES[saved.level] && Array.isArray(saved.tiles) ? saved : null;
    } catch {
        return null;
    }
}

const loadBest = (level: string) => Number(read(bestKey(level))) || 0;

/**
 * „Плъзни и слей“: swipe the treasures on a square board; two equal ones that meet become the next,
 * larger one. This class connects the grid (`MergeGrid`) and the ladder (`LevelChain`) to
 * `SlideMergeLogic`: swipes → SWIPE, the logic's moves → slides, merges and new treasures; it keeps
 * the record per level and the game in progress (a reload goes on where it was).
 */
export class SlideMergeGame extends PuzzleGame<SlideMergeConfig, SlideMergeCommands, SlideMergeOutput> {
    private readonly factory: SlideMergeFactory;
    private logic!: SlideMergeLogic;
    /** The banner shows the goal: it goes with the next swipe. */
    private goalBanner = false;

    constructor(settings: Settings<SlideMergeConfig> | undefined, host: GameHost) {
        super('SlideMerge', DEFAULT_SLIDE_MERGE_CONFIG, settings, host);
        this.factory = new SlideMergeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): SlideMergeComponents {
        return this.parts as SlideMergeComponents;
    }

    protected screen(): SlideMergeComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        const saved = loadSaved();
        this.level = saved?.level ?? level;
        this.logic.start({ level: this.level, best: loadBest(this.level), saved });
    }

    protected newGame(level: string): void {
        write(SAVE_KEY, null);
        this.logic.send({ type: 'NEW_GAME', level, best: loadBest(level) });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        this.listen(p.grid.output.on('swipe'), (direction) => this.logic.send({ type: 'SWIPE', direction }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends SlideMergeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', (e) => {
            const t = this.config.texts;
            this.level = e.level;
            this.hideBanner();
            this.goalBanner = false;
            p.grid.commands.emit('setSize', { size: e.size, tile: this.config.tiles[e.size] ?? 78 });
            p.grid.commands.emit('setTiles', e.tiles);
            p.chain.commands.emit('setGoal', e.goal);
            p.chain.commands.emit('setReached', topLevel(e.tiles));
            p.hint.commands.emit('setText', `${t.goal.replace('{name}', t.names[e.goal - 1] ?? '')} · ${t.hint}`);
            this.relayout();
        });
        on('slid', (e) => {
            if (this.goalBanner) {
                this.goalBanner = false;
                this.hideBanner();
            }
            const labels = [
                ...e.tiles.filter((tile) => tile.from).map((tile) => ({ place: tile.place, text: `+${worth(tile.level)}` })),
                ...e.vanished.map((gone) => ({ place: gone.place, text: `+${VANISH_POINTS}` })),
            ];
            p.grid.commands.emit('move', { tiles: e.tiles, vanished: e.vanished, labels });
            p.chain.commands.emit('setReached', Math.max(topLevel(e.tiles), ...e.made));
            this.save();
            this.notify('slid', { merges: e.made.length + e.vanished.length });
            if (e.made.length) this.notify('merged', { level: Math.max(...e.made) });
        });
        on('blocked', (e) => {
            p.grid.commands.emit('nudge', e.direction);
            this.notify('blocked');
        });
        on('reached', (e) => {
            const t = this.config.texts;
            p.grid.commands.emit('celebrate');
            this.goalBanner = true;
            this.showBanner({ title: t.reached.replace('{name}', t.names[e.level - 1] ?? ''), subtitle: t.reachedDetails, tone: 'success' });
            this.notify('reached', { level: e.level });
        });
        on('over', (e) => {
            const t = this.config.texts;
            write(bestKey(this.level), String(e.best));
            write(SAVE_KEY, null);
            this.goalBanner = false;
            this.showBanner({ title: e.record ? t.record.replace('{score}', String(e.score)) : t.over, subtitle: t.overDetails.replace('{score}', String(e.score)), tone: e.record ? 'success' : 'warning' });
            this.notify('over', { score: e.score, record: e.record });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Keeps the game in progress (a reload goes on with it). */
    private save(): void {
        const ctx = this.logic.snapshot?.context;
        if (ctx && !ctx.over) write(SAVE_KEY, JSON.stringify(saveOf(ctx)));
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const t = this.config.texts;
        const phase: SlideMergePhase = s.hasTag('over') ? 'over' : 'playing';
        this.notify('phase', phase);
        this.showReplay(phase === 'over', this.p.tools);
        this.p.score.commands.emit('setText', `${t.score} ${s.context.score}`);
        this.p.best.commands.emit('setText', `${t.best} ${Math.max(s.context.best, s.context.score)}`);
        this.p.grid.commands.emit('setInteractive', phase === 'playing');
    }
}
