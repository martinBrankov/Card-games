import type { Modal, PointPiece, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { XiangqiFactory, type XiangqiComponents } from './XiangqiFactory';
import type { XiangqiLogic } from './XiangqiLogic';
import { DEFAULT_XIANGQI_CONFIG, type XiangqiConfig } from './config';
import { generalOf, legalMoves, sideOf, type Board } from './rules';
import type { XiangqiContext, XiangqiEmitted, XiangqiPhase } from './types';

export interface XiangqiCommands {
    restart: void;
}

export interface XiangqiOutput {
    phase: XiangqiPhase;
    moved: { captured: boolean; check: boolean };
    over: { result: string };
}

type Emitted<T extends XiangqiEmitted['type']> = Extract<XiangqiEmitted, { type: T }>;

/**
 * „Китайски шах“ against Георги on a board of points (`PointBoard`): a tap on a red piece rings it and dots
 * its legal moves, a tap on a dot moves it. Each piece keeps an id while it moves, so the board slides it.
 */
export class XiangqiGame extends PuzzleGame<XiangqiConfig, XiangqiCommands, XiangqiOutput> {
    private readonly factory: XiangqiFactory;
    private logic!: XiangqiLogic;
    private selected: number | null = null;
    /** The id of the piece on every point, and the ply it is true for. */
    private ids: (string | null)[] = [];
    private idPlies = -1;

    constructor(settings: Settings<XiangqiConfig> | undefined, host: GameHost) {
        super('Xiangqi', DEFAULT_XIANGQI_CONFIG, settings, host);
        this.factory = new XiangqiFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): XiangqiComponents {
        return this.parts as XiangqiComponents;
    }

    protected screen(): XiangqiComponents {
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

    private phase(): XiangqiPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('tap'), (point) => this.tap(point));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends XiangqiEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.choose(null);
        });
        on('moved', (e) => this.notify('moved', { captured: e.captured !== 0, check: e.check }));
        on('over', (e) => {
            const title = e.result === 'draw' ? t.draw : e.result === 'won' ? (e.reason === 'mate' ? t.mateWon : t.stalemateWon) : e.reason === 'mate' ? t.mateLost : t.stalemateLost;
            this.showBanner({ title, tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private tap(point: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.phase() !== 'playerTurn') return;
        if (sideOf(ctx.board[point]) === 'red') return this.choose(this.selected === point ? null : point);
        if (this.selected !== null && legalMoves(ctx.board, 'red').some((m) => m.from === this.selected && m.to === point)) {
            const from = this.selected;
            this.choose(null);
            this.logic.send({ type: 'MOVE', from, to: point });
            return;
        }
        this.choose(null);
    }

    private choose(point: number | null): void {
        this.selected = point;
        const ctx = this.logic.snapshot?.context;
        const targets = point !== null && ctx ? legalMoves(ctx.board, 'red').filter((m) => m.from === point).map((m) => m.to) : [];
        this.p.board.commands.emit('setSelected', point);
        this.p.board.commands.emit('setTargets', targets);
        this.showStatus();
    }

    /** Keeps every piece's id in step with the board: one new ply moves an id, anything else starts afresh. */
    private syncIds(ctx: XiangqiContext): void {
        if (ctx.plies === this.idPlies) return;
        if (ctx.plies === this.idPlies + 1 && ctx.last && this.ids.length) {
            this.ids[ctx.last.to] = this.ids[ctx.last.from];
            this.ids[ctx.last.from] = null;
        } else this.ids = ctx.board.map((piece, i) => (piece ? `p${i}` : null));
        this.idPlies = ctx.plies;
    }

    private pieces(board: Board): PointPiece[] {
        const t = this.config.texts;
        return board.flatMap((piece, at) => {
            if (!piece) return [];
            // whoever has the other side sees the board from their end, with their own black pieces
            const side = piece > 0 === (this.logic.side === 0) ? 'red' : 'black';
            const type = Math.abs(piece);
            return [{ id: this.ids[at] ?? `x${at}`, at, side: side === 'red' ? 1 : 2, label: t.pieces[side][type] ?? '?', image: this.factory.pieceImage(side, type) } as PointPiece];
        });
    }

    private showStatus(): void {
        const ctx = this.logic.snapshot?.context;
        const t = this.config.texts;
        const phase = this.phase();
        const text = phase === 'playerTurn' ? (this.selected !== null ? t.chosen : ctx?.check ? t.check : this.yourTurn) : phase === 'botTurn' ? t.botTurn : '';
        this.p.status.commands.emit('setText', text);
    }

    private get yourTurn(): string {
        const { yourTurnAs, sides } = this.config.texts;
        return yourTurnAs.replace('{side}', sides[this.logic.side]);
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
        this.syncIds(ctx);
        p.board.commands.emit('setPieces', this.pieces(ctx.board));
        p.board.commands.emit('setLast', ctx.last);
        p.board.commands.emit('setCheck', ctx.check && !ctx.result ? generalOf(ctx.board, ctx.turn) : null);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        if (phase !== 'playerTurn' && this.selected !== null) this.choose(null);
        p.you.commands.emit('setScore', String(ctx.score.won));
        p.bot.commands.emit('setScore', String(ctx.score.lost));
        p.moves.commands.emit('setText', `${t.moves} ${Math.floor(ctx.plies / 2) + 1}`);
        this.showStatus();
    }
}
