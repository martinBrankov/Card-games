import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { HalmaFactory, type HalmaComponents } from './HalmaFactory';
import type { HalmaLogic } from './HalmaLogic';
import { DEFAULT_HALMA_CONFIG, type HalmaConfig } from './config';
import { destinations } from './rules';
import type { HalmaEmitted, HalmaPhase } from './types';

export interface HalmaCommands {
    restart: void;
}

export interface HalmaOutput {
    phase: HalmaPhase;
    moved: { side: string; jumps: number };
    over: { result: string };
}

type Emitted<T extends HalmaEmitted['type']> = Extract<HalmaEmitted, { type: T }>;

/**
 * „Китайска дама“ against Георги on the star (`PegBoard`): a tap on an own marble rings it and marks where
 * it can go (steps and whole chains of jumps), a tap on a mark moves it there – it hops along the chain.
 */
export class HalmaGame extends PuzzleGame<HalmaConfig, HalmaCommands, HalmaOutput> {
    private readonly factory: HalmaFactory;
    private logic!: HalmaLogic;
    /** The board as against the computer. */
    private look!: HalmaComponents['board']['settings'];
    private selected: number | null = null;
    /** The move count the board shows (a new one hops the marble first). */
    private shownMoves = -1;
    private note = '';

    constructor(settings: Settings<HalmaConfig> | undefined, host: GameHost) {
        super('Halma', DEFAULT_HALMA_CONFIG, settings, host);
        this.factory = new HalmaFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): HalmaComponents {
        return this.parts as HalmaComponents;
    }

    protected screen(): HalmaComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(level: string): void {
        this.logic.start({ level, botDelay: this.config.botDelay });
    }

    protected newGame(level: string): void {
        this.logic.send({ type: 'NEW_GAME', level });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private phase(): HalmaPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected override takeSide(side: number): void {
        const { zones, assets: { marbles, marbleImages } } = this.look;
        const colors = fromSide(zones.map((zone) => zone.color), side);
        this.p.board.configure({ zones: zones.map((zone, i) => ({ ...zone, color: colors[i] })), assets: { marbles: fromSide(marbles, side), marbleImages: fromSide(marbleImages, side) } });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.look = p.board.settings;
        this.listen(p.board.output.on('tap'), (hole) => this.tap(hole));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends HalmaEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.shownMoves = -1;
            this.note = '';
            this.choose(null);
        });
        on('moved', (e) => {
            this.note = e.side === 'bot' && e.jumps > 1 ? t.botJumped.replace('{n}', String(e.jumps)) : '';
            this.notify('moved', { side: e.side, jumps: e.jumps });
        });
        on('over', (e) => {
            this.showBanner({ title: e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw, tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** Own marble → choose it; a marked hole → move there; anything else → let go. */
    private tap(hole: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.phase() !== 'playerTurn') return;
        if (ctx.board[hole] === 1) return this.choose(this.selected === hole ? null : hole);
        if (this.selected !== null && destinations(ctx.board, this.selected).has(hole)) {
            const from = this.selected;
            this.choose(null);
            this.logic.send({ type: 'MOVE', from, to: hole });
            return;
        }
        this.choose(null);
    }

    private choose(hole: number | null): void {
        this.selected = hole;
        const ctx = this.logic.snapshot?.context;
        this.p.board.commands.emit('setSelected', hole);
        this.p.board.commands.emit('setTargets', hole !== null && ctx ? [...destinations(ctx.board, hole).keys()] : []);
        this.showStatus();
    }

    private showStatus(): void {
        const t = this.config.texts;
        const phase = this.phase();
        const text = phase === 'playerTurn' ? (this.selected !== null ? t.chosen : this.note || t.yourTurn) : phase === 'botTurn' ? t.botTurn : '';
        this.p.status.commands.emit('setText', text);
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const t = this.config.texts;
        const p = this.p;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        this.showReplay(phase === 'over', this.p.tools);
        if (ctx.moves !== this.shownMoves && ctx.lastPath.length > 1 && this.shownMoves >= 0) p.board.commands.emit('move', { path: ctx.lastPath });
        this.shownMoves = ctx.moves;
        p.board.commands.emit('setMarbles', ctx.board);
        p.board.commands.emit('setTrace', ctx.lastPath);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        if (phase !== 'playerTurn' && this.selected !== null) this.choose(null);
        p.you.commands.emit('setScore', String(ctx.score.won));
        p.bot.commands.emit('setScore', String(ctx.score.lost));
        p.moves.commands.emit('setText', `${t.moves} ${Math.floor(ctx.moves / 2) + 1}`);
        this.showStatus();
    }
}
