import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide, STONE_COLORS } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { GomokuFactory, type GomokuComponents } from './GomokuFactory';
import type { GomokuLogic } from './GomokuLogic';
import { DEFAULT_GOMOKU_CONFIG, type GomokuConfig } from './config';
import type { GomokuEmitted, GomokuPhase } from './types';

export interface GomokuCommands {
    restart: void;
}

export interface GomokuOutput {
    phase: GomokuPhase;
    played: { player: 1 | 2 };
    over: { result: string };
}

type Emitted<T extends GomokuEmitted['type']> = Extract<GomokuEmitted, { type: T }>;

/**
 * „Пет в редица“ against Георги. This class connects the board (`StoneBoard` on crossings) to
 * `GomokuLogic`: taps → PLAY, the logic's board → the stones, the last stone marked, the winning five lit.
 */
export class GomokuGame extends PuzzleGame<GomokuConfig, GomokuCommands, GomokuOutput> {
    private readonly factory: GomokuFactory;
    private logic!: GomokuLogic;
    /** The pictures of the player's and the opponent's, as against the computer. */
    private stoneImages: (string | null)[] = [];

    constructor(settings: Settings<GomokuConfig> | undefined, host: GameHost) {
        super('Gomoku', DEFAULT_GOMOKU_CONFIG, settings, host);
        this.factory = new GomokuFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): GomokuComponents {
        return this.parts as GomokuComponents;
    }

    protected screen(): GomokuComponents {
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

    private phase(): GomokuPhase | null {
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
        const on = <T extends GomokuEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('played', (e) => this.notify('played', { player: e.player }));
        on('over', (e) => {
            this.showBanner({ title: e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw, tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** With other people the line also says which colour is the player's: the board may still be empty. */
    private get yourTurn(): string {
        const { yourTurn, yourTurnAs, sides } = this.config.texts;
        return this.onlineTable ? yourTurnAs.replace('{side}', sides[this.logic.side]) : yourTurn;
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
        p.board.commands.emit('setLast', ctx.last);
        p.board.commands.emit('setLine', ctx.line);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        const [mine, theirs] = fromSide(STONE_COLORS, this.logic.side);
        p.you.commands.emit('setStone', mine);
        p.bot.commands.emit('setStone', theirs);
        p.moves.commands.emit('setText', `${t.moves} ${ctx.moves}`);
        p.status.commands.emit('setText', phase === 'playerTurn' ? this.yourTurn : phase === 'botTurn' ? t.botTurn : '');
    }
}
