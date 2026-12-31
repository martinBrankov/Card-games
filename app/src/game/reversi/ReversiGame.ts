import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide, STONE_COLORS } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ReversiFactory, type ReversiComponents } from './ReversiFactory';
import type { ReversiLogic } from './ReversiLogic';
import { DEFAULT_REVERSI_CONFIG, type ReversiConfig } from './config';
import { count, legalMoves } from './rules';
import type { ReversiEmitted, ReversiPhase } from './types';

export interface ReversiCommands {
    restart: void;
}

export interface ReversiOutput {
    phase: ReversiPhase;
    played: { player: 1 | 2 };
    passed: void;
    over: { result: string };
}

type Emitted<T extends ReversiEmitted['type']> = Extract<ReversiEmitted, { type: T }>;

/**
 * „Реверси“ against Георги. This class connects the board (`StoneBoard` in squares) to `ReversiLogic`:
 * taps → PLAY, the logic's board → the discs (turned ones flip over), dots on the legal places in the
 * player's turn, the counts, whose turn it is, passes and the result.
 */
export class ReversiGame extends PuzzleGame<ReversiConfig, ReversiCommands, ReversiOutput> {
    private readonly factory: ReversiFactory;
    private logic!: ReversiLogic;
    /** The pictures of the player's and the opponent's, as against the computer. */
    private stoneImages: (string | null)[] = [];

    constructor(settings: Settings<ReversiConfig> | undefined, host: GameHost) {
        super('Reversi', DEFAULT_REVERSI_CONFIG, settings, host);
        this.factory = new ReversiFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ReversiComponents {
        return this.parts as ReversiComponents;
    }

    protected screen(): ReversiComponents {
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

    private phase(): ReversiPhase | null {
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
        const on = <T extends ReversiEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            p.board.commands.emit('setLine', []);
        });
        on('played', (e) => this.notify('played', { player: e.player }));
        on('passed', (e) => {
            this.showBanner({ title: t.passed.replace('{who}', e.player === 1 ? t.you : t.bot), tone: 'info' }, 1600);
            this.notify('passed');
        });
        on('over', (e) => {
            const title = e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw;
            this.showBanner({ title, subtitle: t.score.replace('{black}', String(e.black)).replace('{white}', String(e.white)), tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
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
        const { black, white } = count(ctx.board);
        p.board.commands.emit('setStones', ctx.board);
        p.board.commands.emit('setLast', ctx.last);
        p.board.commands.emit('setHints', phase === 'playerTurn' ? legalMoves(ctx.board, 1) : []);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        const [mine, theirs] = fromSide(STONE_COLORS, this.logic.side);
        p.you.commands.emit('setStone', mine);
        p.bot.commands.emit('setStone', theirs);
        p.you.commands.emit('setScore', String(black));
        p.bot.commands.emit('setScore', String(white));
        p.status.commands.emit('setText', phase === 'playerTurn' ? t.yourTurn : phase === 'botTurn' ? t.botTurn : '');
    }
}
