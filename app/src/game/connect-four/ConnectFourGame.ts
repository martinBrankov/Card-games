import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ConnectFourFactory, type ConnectFourComponents } from './ConnectFourFactory';
import type { ConnectFourLogic } from './ConnectFourLogic';
import { DEFAULT_CONNECT_FOUR_CONFIG, type ConnectFourConfig } from './config';
import type { ConnectFourEmitted, ConnectFourPhase } from './types';

export interface ConnectFourCommands {
    restart: void;
}

export interface ConnectFourOutput {
    phase: ConnectFourPhase;
    played: { disc: 1 | 2 };
    over: { result: string };
}

type Emitted<T extends ConnectFourEmitted['type']> = Extract<ConnectFourEmitted, { type: T }>;

/**
 * „Четири в редица“ against Георги. This class connects the upright board (`DropBoard`) to
 * `ConnectFourLogic`: a tapped column → PLAY, the logic's board → the discs (new ones drop in), the
 * winning four ringed, the score.
 */
export class ConnectFourGame extends PuzzleGame<ConnectFourConfig, ConnectFourCommands, ConnectFourOutput> {
    private readonly factory: ConnectFourFactory;
    private logic!: ConnectFourLogic;
    /** The discs of the player and the opponent, as against the computer. */
    private discs!: ConnectFourComponents['board']['settings']['assets'];

    constructor(settings: Settings<ConnectFourConfig> | undefined, host: GameHost) {
        super('ConnectFour', DEFAULT_CONNECT_FOUR_CONFIG, settings, host);
        this.factory = new ConnectFourFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ConnectFourComponents {
        return this.parts as ConnectFourComponents;
    }

    protected screen(): ConnectFourComponents {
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

    private phase(): ConnectFourPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected override takeSide(side: number): void {
        const { discs, discImages } = this.discs;
        this.p.board.configure({ assets: { discs: fromSide(discs, side), discImages: fromSide(discImages, side) } });
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.discs = p.board.settings.assets;
        this.listen(p.board.output.on('tap'), (column) => this.logic.send({ type: 'PLAY', column }));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends ConnectFourEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => this.hideBanner());
        on('played', (e) => this.notify('played', { disc: e.disc }));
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
        p.board.commands.emit('setDiscs', ctx.board);
        p.board.commands.emit('setLine', ctx.line);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        p.you.commands.emit('setScore', String(ctx.score.won));
        p.bot.commands.emit('setScore', String(ctx.score.lost));
        p.draws.commands.emit('setText', `${t.draws} ${ctx.score.draw}`);
        const empty = ctx.board.every((d) => d === 0);
        p.status.commands.emit('setText', phase === 'playerTurn' ? this.yourTurn : phase === 'botTurn' ? (empty ? t.botFirst : t.botTurn) : '');
    }
}
