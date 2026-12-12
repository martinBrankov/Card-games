import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { LiquidSortFactory, type LiquidSortComponents } from './LiquidSortFactory';
import type { LiquidSortLogic } from './LiquidSortLogic';
import { DEFAULT_LIQUID_SORT_CONFIG, type LiquidSortConfig } from './config';
import { complete, type Tubes } from './rules';
import type { LiquidSortEmitted, LiquidSortPhase } from './types';

export interface LiquidSortCommands {
    restart: void;
}

export interface LiquidSortOutput {
    phase: LiquidSortPhase;
    picked: void;
    poured: void;
    filled: void;
    refused: void;
    won: void;
}

type Emitted<T extends LiquidSortEmitted['type']> = Extract<LiquidSortEmitted, { type: T }>;

const SOLVED_KEY = 'liquid-sort.solved';

/** Puzzles solved per level. */
function loadSolved(): Record<string, number> {
    try {
        return JSON.parse(globalThis.localStorage?.getItem(SOLVED_KEY) ?? '{}') as Record<string, number>;
    } catch {
        return {};
    }
}

function countSolved(level: string): void {
    try {
        const all = loadSolved();
        globalThis.localStorage?.setItem(SOLVED_KEY, JSON.stringify({ ...all, [level]: (all[level] ?? 0) + 1 }));
    } catch {
        // no storage
    }
}

/** When exactly one tube got shorter and one longer, that was a pour (an undo is one backwards). */
function pourBetween(before: Tubes, after: Tubes): { from: number; to: number } | undefined {
    if (before.length !== after.length) return undefined;
    const changed = after.flatMap((t, i) => (t.join() === before[i].join() ? [] : [i]));
    if (changed.length !== 2) return undefined;
    const [a, b] = changed;
    if (after[a].length < before[a].length && after[b].length > before[b].length) return { from: a, to: b };
    if (after[b].length < before[b].length && after[a].length > before[a].length) return { from: b, to: a };
    return undefined;
}

/** „Сортирай течностите“: taps on the tubes (`TubeRack`) pick and pour; undo, restart, an extra tube, hints. */
export class LiquidSortGame extends PuzzleGame<LiquidSortConfig, LiquidSortCommands, LiquidSortOutput> {
    private readonly factory: LiquidSortFactory;
    private logic!: LiquidSortLogic;
    private shownTubes: Tubes | null = null;

    constructor(settings: Settings<LiquidSortConfig> | undefined, host: GameHost) {
        super('LiquidSort', DEFAULT_LIQUID_SORT_CONFIG, settings, host);
        this.factory = new LiquidSortFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): LiquidSortComponents {
        return this.parts as LiquidSortComponents;
    }

    protected screen(): LiquidSortComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.shownTubes = null;
        this.logic.start({ level });
    }

    protected newGame(level: string): void {
        this.shownTubes = null;
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.rack.output.on('tap'), (tube) => this.logic.send({ type: 'TAP', tube }));
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'UNDO') this.logic.send({ type: 'UNDO' });
            if (id === 'RESET') this.logic.send({ type: 'RESET' });
            if (id === 'HINT') this.logic.send({ type: 'HINT' });
            if (id === 'ADD') this.logic.send({ type: 'ADD_TUBE' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends LiquidSortEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('selected', () => this.notify('picked'));
        on('poured', () => this.notify('poured'));
        on('filled', () => this.notify('filled'));
        on('refused', () => this.notify('refused'));
        on('won', (e) => {
            countSolved(this.level);
            this.showBanner({ title: t.won, subtitle: t.wonDetails.replace('{moves}', String(e.moves)) + (e.hints ? t.wonHints.replace('{hints}', String(e.hints)) : ''), tone: 'success' });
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
        const phase: LiquidSortPhase = s.hasTag('won') ? 'won' : 'playing';
        this.notify('phase', phase);
        if (ctx.tubes !== this.shownTubes) {
            const pour = this.shownTubes ? pourBetween(this.shownTubes, ctx.tubes) : undefined;
            this.shownTubes = ctx.tubes;
            p.rack.commands.emit('setTubes', { tubes: ctx.tubes, pour });
        }
        p.rack.commands.emit('setSelected', ctx.selected);
        p.rack.commands.emit('setInteractive', phase === 'playing');
        const colours = new Set(ctx.tubes.flat()).size;
        const done = ctx.tubes.filter((tube) => complete(tube, ctx.capacity)).length;
        p.moves.commands.emit('setText', `${t.moves} ${ctx.moves}`);
        p.solved.commands.emit('setText', `${t.solved} ${loadSolved()[ctx.level] ?? 0}`);
        const status =
            phase === 'won' ? ''
            : ctx.stuck ? (ctx.extra ? t.stuckNoExtra : t.stuck)
            : ctx.selected >= 0 ? t.picked
            : ctx.moves === 0 && !ctx.history.length ? t.start
            : t.progress.replace('{n}', String(done)).replace('{total}', String(colours));
        p.status.commands.emit('setText', status);
        p.tools.commands.emit('showOnly', phase === 'playing' ? ['UNDO', 'RESET', 'HINT', 'ADD'] : ['NEW']);
        p.tools.commands.emit('setEnabled', { id: 'UNDO', enabled: ctx.history.length > 0 });
        p.tools.commands.emit('setEnabled', { id: 'RESET', enabled: ctx.history.length > 0 });
        p.tools.commands.emit('setEnabled', { id: 'ADD', enabled: !ctx.extra });
    }
}
