import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DotsFactory, type DotsComponents } from './DotsFactory';
import type { DotsLogic } from './DotsLogic';
import { DEFAULT_DOTS_CONFIG, type DotsConfig } from './config';
import { score } from './moves';
import type { DotsEmitted, DotsPhase } from './types';

export interface DotsCommands {
    restart: void;
}

export interface DotsOutput {
    phase: DotsPhase;
    drawn: { closed: number };
    over: { result: string };
}

type Emitted<T extends DotsEmitted['type']> = Extract<DotsEmitted, { type: T }>;

/**
 * „Точки и квадратчета“ against Георги. This class connects the `DotsBoard` to `DotsLogic`: a tap
 * between two dots → DRAW; the logic's lines and boxes → the board (the last line marked), the
 * boxes each has, whose turn it is and the end.
 */
export class DotsGame extends PuzzleGame<DotsConfig, DotsCommands, DotsOutput> {
    private readonly factory: DotsFactory;
    private logic!: DotsLogic;
    /** The colours as against the computer. */
    private look!: DotsComponents['board']['settings']['assets'];

    constructor(settings: Settings<DotsConfig> | undefined, host: GameHost) {
        super('Dots', DEFAULT_DOTS_CONFIG, settings, host);
        this.factory = new DotsFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): DotsComponents {
        return this.parts as DotsComponents;
    }

    protected screen(): DotsComponents {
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

    private phase(): DotsPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected override takeSide(side: number): void {
        const { players, lineImages, boxImages } = this.look;
        const colors = fromSide(players, side) as [number, number];
        this.p.board.configure({ assets: { players: colors, lineImages: fromSide(lineImages, side) as [string, string], boxImages: fromSide(boxImages, side) as [string, string] } });
        this.p.you.commands.emit('setColor', colors[0]);
        this.p.bot.commands.emit('setColor', colors[1]);
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.look = p.board.settings.assets;
        this.listen(p.board.output.on('tap'), (line) => this.logic.send({ type: 'DRAW', line }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends DotsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('drawn', (e) => this.notify('drawn', { closed: e.closed }));
        on('over', (e) => {
            this.showBanner({ title: e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw, subtitle: t.score.replace('{you}', String(e.you)).replace('{bot}', String(e.bot)), tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        this.showReplay(phase === 'over', this.p.tools);
        const t = this.config.texts;
        const p = this.p;
        const { you, bot } = score(ctx);
        p.board.commands.emit('setState', { lines: ctx.lines, boxes: ctx.boxes });
        p.board.commands.emit('setLast', ctx.last);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        p.you.commands.emit('setScore', String(you));
        p.bot.commands.emit('setScore', String(bot));
        // your own line was the last one and it is your turn again: it closed a box
        const again = phase === 'playerTurn' && ctx.last !== null && ctx.lines[ctx.last] === 1;
        p.status.commands.emit('setText', phase === 'playerTurn' ? (again ? t.again : t.yourTurn) : phase === 'botTurn' ? t.botTurn : '');
    }
}
