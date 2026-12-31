import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { TicTacToeFactory, type TicTacToeComponents } from './TicTacToeFactory';
import type { TicTacToeLogic } from './TicTacToeLogic';
import { DEFAULT_TIC_TAC_TOE_CONFIG, type TicTacToeConfig } from './config';
import type { TicTacToeEmitted, TicTacToePhase } from './types';

export interface TicTacToeCommands {
    restart: void;
}

export interface TicTacToeOutput {
    phase: TicTacToePhase;
    played: { mark: 1 | 2 };
    over: { result: string };
}

type Emitted<T extends TicTacToeEmitted['type']> = Extract<TicTacToeEmitted, { type: T }>;

/**
 * „Морски шах“ against Мира. This class connects the board (`StoneBoard` in cells, the marks as its
 * stones) to `TicTacToeLogic`: taps → PLAY, the logic's board → the marks, the winning three lit, the score.
 */
export class TicTacToeGame extends PuzzleGame<TicTacToeConfig, TicTacToeCommands, TicTacToeOutput> {
    private readonly factory: TicTacToeFactory;
    private logic!: TicTacToeLogic;
    /** The pictures of the player's and the opponent's, as against the computer. */
    private stoneImages: (string | null)[] = [];

    constructor(settings: Settings<TicTacToeConfig> | undefined, host: GameHost) {
        super('TicTacToe', DEFAULT_TIC_TAC_TOE_CONFIG, settings, host);
        this.factory = new TicTacToeFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): TicTacToeComponents {
        return this.parts as TicTacToeComponents;
    }

    protected screen(): TicTacToeComponents {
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

    private phase(): TicTacToePhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected override takeSide(side: number): void {
        const [black, white] = fromSide(this.stoneImages, side);
        this.p.board.configure({ assets: { blackImage: black, whiteImage: white } });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        const { blackImage, whiteImage } = p.board.settings.assets;
        this.stoneImages = [blackImage, whiteImage];
        this.listen(p.board.output.on('tap'), (cell) => this.logic.send({ type: 'PLAY', cell }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends TicTacToeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('played', (e) => this.notify('played', { mark: e.mark }));
        on('over', (e) => {
            this.showBanner({ title: e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw, tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The line also says which mark is the player's. */
    private get yourTurn(): string {
        const { yourTurnAs, sides } = this.config.texts;
        return yourTurnAs.replace('{side}', sides[this.logic.side]);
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
        p.board.commands.emit('setStones', ctx.board);
        p.board.commands.emit('setLine', ctx.line);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        p.you.commands.emit('setScore', String(ctx.score.won));
        p.bot.commands.emit('setScore', String(ctx.score.lost));
        p.draws.commands.emit('setText', `${t.draws} ${ctx.score.draw}`);
        const empty = ctx.board.every((m) => m === 0);
        p.status.commands.emit('setText', phase === 'playerTurn' ? this.yourTurn : phase === 'botTurn' ? (empty ? t.botFirst : t.botTurn) : '');
    }
}
