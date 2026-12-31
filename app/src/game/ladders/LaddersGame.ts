import type { Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { fromSide } from '../base/sides';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { LaddersFactory, type LaddersComponents } from './LaddersFactory';
import type { LaddersLogic } from './LaddersLogic';
import { DEFAULT_LADDERS_CONFIG, type LaddersConfig } from './config';
import { landing } from './moves';
import { LINKS } from './rules';
import type { LaddersEmitted, LaddersPhase } from './types';

export interface LaddersCommands {
    restart: void;
}

export interface LaddersOutput {
    phase: LaddersPhase;
    rolled: void;
    climbed: void;
    slid: void;
    won: { you: boolean };
}

type Emitted<T extends LaddersEmitted['type']> = Extract<LaddersEmitted, { type: T }>;

const PAWNS = ['you', 'bot'] as const;

/**
 * „Змии и стълби“ against Георги. A roll shows the die tumbling over the board, then a player taps the destination before it walks
 * square by square (`LadderBoard.move`) and rides a ladder up or a snake down; when the board says
 * `moved` the logic hears DONE and the next turn (Георги's after a moment) begins.
 */
export class LaddersGame extends PuzzleGame<LaddersConfig, LaddersCommands, LaddersOutput> {
    private readonly factory: LaddersFactory;
    private logic!: LaddersLogic;
    private rolling = false;
    private pending: Emitted<'moved'> | null = null;

    constructor(settings: Settings<LaddersConfig> | undefined, host: GameHost) {
        super('Ladders', DEFAULT_LADDERS_CONFIG, settings, host);
        this.factory = new LaddersFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): LaddersComponents {
        return this.parts as LaddersComponents;
    }

    protected screen(): LaddersComponents {
        return this.factory.createComponents();
    }

    protected makeDialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.factory.dialog(settings);
    }

    protected startLogic(): void {
        this.logic.start({ botDelay: this.config.botDelay });
    }

    protected newGame(): void {
        this.logic.send({ type: 'NEW_GAME' });
    }

    protected stopLogic(): void {
        this.logic?.destroy();
    }

    private phase(): LaddersPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'choosing', 'waiting', 'moving', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    /** The player's and the opponent's colour (and pawn): at a table of the server each has their own. */
    private get colors(): number[] {
        return fromSide(this.config.colors, this.logic.side);
    }

    private get pawnImages(): (string | null)[] {
        return fromSide(this.p.board.settings.assets.pawnImages, this.logic.side);
    }

    protected wire(): void {
        const p = this.p;
        this.logic = this.factory.createLogic();
        p.board.commands.emit('setLinks', [...LINKS]);
        this.listen(p.tools.output.on('action'), (id) => {
            if (id === 'ROLL') this.logic.send({ type: 'ROLL' });
            if (id === 'NEW') this.newGame();
        });
        this.listen(p.dice.output.on('landed'), () => {
            this.rolling = false;
            p.dice.commands.emit('hide');
            if (this.pending) this.walk();
            else this.showState();
        });
        this.listen(p.board.output.on('destination'), (square) => this.logic.send({ type: 'MOVE', square }));
        this.listen(p.board.output.on('moved'), () => {
            p.dice.commands.emit('hide');
            this.relayout();
            this.logic.send({ type: 'DONE' });
        });
        const on = <T extends LaddersEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const setPawns = (squares: readonly number[]) => p.board.commands.emit('setPawns', PAWNS.map((id, i) => ({ id, square: squares[i], color: this.colors[i], image: this.pawnImages[i] })));
        // the page opened in the middle of a game
        this.listen(this.logic.resumed$, ({ squares }) => {
            setPawns(squares);
            this.relayout();
        });
        on('started', () => {
            this.hideBanner();
            this.rolling = false;
            this.pending = null;
            p.dice.commands.emit('hide');
            setPawns([0, 0]);
            this.relayout();
        });
        on('rolled', (e) => {
            this.rolling = true;
            p.dice.commands.emit('show', { values: [e.value], roll: true });
            this.notify('rolled');
        });
        on('moved', (e) => {
            this.pending = e;
            if (!this.rolling) this.walk();
        });
        on('won', (e) => this.notify('won', { you: e.who === 0 }));
        this.listen(this.logic.state$, () => this.showState());
    }

    /** The die landed: walk the pawn, then say what happened. */
    private walk(): void {
        const e = this.pending;
        if (!e) return;
        this.pending = null;
        const t = this.config.texts;
        this.p.status.commands.emit('setText', '');
        this.p.board.commands.emit('move', { id: PAWNS[e.who], path: e.path, ride: e.ride ?? undefined });
        const up = e.ride !== null && e.ride > e.path[e.path.length - 1];
        if (e.ride !== null) {
            this.p.status.commands.emit('setText', up ? t.ladder : t.snake);
            this.notify(up ? 'climbed' : 'slid');
        } else if (e.again) this.p.status.commands.emit('setText', t.again);
    }

    private showState(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.p.tools.commands.emit('showOnly', phase === 'over' ? ['NEW'] : ['ROLL']);
        const t = this.config.texts;
        const p = this.p;
        if (phase !== 'moving') {
            p.you.commands.emit('setScore', String(ctx.squares[0]));
            p.bot.commands.emit('setScore', String(ctx.squares[1]));
        }
        p.you.commands.emit('setColor', this.colors[0]);
        p.bot.commands.emit('setColor', this.colors[1]);
        p.you.commands.emit('setActive', phase !== 'over' && ctx.turn === 0);
        p.bot.commands.emit('setActive', phase !== 'over' && ctx.turn === 1);
        p.tools.commands.emit('setEnabled', { id: 'ROLL', enabled: phase === 'playerTurn' });
        if (phase === 'choosing' && !this.rolling) {
            const square = landing(ctx);
            p.board.commands.emit('choose', square);
            p.status.commands.emit('setText', ctx.lastRoll + ' · ' + t.selectSquare + ' ' + square);
        }
        if (phase === 'waiting') p.status.commands.emit('setText', t.bot + ' · ' + ctx.lastRoll);
        if (this.rolling) p.status.commands.emit('setText', '');
        if (phase === 'playerTurn') p.status.commands.emit('setText', t.yourTurn);
        if (phase === 'botTurn') p.status.commands.emit('setText', t.botTurn);
        if (phase === 'over' && ctx.winner !== null) {
            p.status.commands.emit('setText', '');
            this.showBanner({ title: ctx.winner === 0 ? t.won : t.lost, tone: ctx.winner === 0 ? 'success' : 'danger' });
        }
    }
}
