import type { Modal, PointPiece, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { ShogiFactory, type ShogiComponents } from './ShogiFactory';
import type { ShogiLogic } from './ShogiLogic';
import { DEFAULT_SHOGI_CONFIG, type ShogiConfig } from './config';
import { HAND_KINDS, PROMOTED, kindOf, kingOf, legalMoves, sideOf, type Hand, type Move } from './rules';
import type { ShogiContext, ShogiEmitted, ShogiPhase } from './types';

export interface ShogiCommands {
    restart: void;
}

export interface ShogiOutput {
    phase: ShogiPhase;
    moved: { captured: boolean; check: boolean };
    over: { result: string };
}

type Emitted<T extends ShogiEmitted['type']> = Extract<ShogiEmitted, { type: T }>;

/**
 * „Шоги“ against Георги on a 9 × 9 board (`PointBoard` in cells, pentagon pieces; his turned round). A tap on
 * an own piece – or on a kind in hand – marks its legal targets; a tap on a target moves (asking about
 * promotion when both are allowed) or drops. Each piece keeps an id while it moves, so the board slides it.
 */
export class ShogiGame extends PuzzleGame<ShogiConfig, ShogiCommands, ShogiOutput> {
    private readonly factory: ShogiFactory;
    private logic!: ShogiLogic;
    private selected: number | null = null;
    private dropKind: number | null = null;
    private ids: (string | null)[] = [];
    private idPlies = -1;

    constructor(settings: Settings<ShogiConfig> | undefined, host: GameHost) {
        super('Shogi', DEFAULT_SHOGI_CONFIG, settings, host);
        this.factory = new ShogiFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): ShogiComponents {
        return this.parts as ShogiComponents;
    }

    protected screen(): ShogiComponents {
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

    private phase(): ShogiPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.board.output.on('tap'), (square) => this.tap(square));
        this.listen(p.hand.output.on('action'), (id) => this.chooseDrop(Number(id.split(':')[1])));
        this.listen(p.tools.output.on('action'), () => this.newGame(this.level));
        const on = <T extends ShogiEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.clearChoice();
        });
        on('moved', (e) => this.notify('moved', { captured: e.captured !== 0, check: e.check }));
        on('over', (e) => {
            this.showBanner({ title: e.result === 'won' ? t.won : e.result === 'lost' ? t.lost : t.draw, tone: e.result === 'won' ? 'success' : e.result === 'lost' ? 'danger' : 'info' });
            this.notify('over', { result: e.result });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    private moves(): Move[] {
        const ctx = this.logic.snapshot?.context;
        return ctx && this.phase() === 'playerTurn' ? legalMoves(ctx.pos, 'sente') : [];
    }

    private tap(square: number): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.phase() !== 'playerTurn') return;
        if (this.dropKind !== null) {
            const drop = this.moves().find((m) => m.from === null && m.drop === this.dropKind && m.to === square);
            this.clearChoice();
            if (drop) this.logic.send({ type: 'MOVE', move: drop });
            return;
        }
        if (sideOf(ctx.pos.board[square]) === 'sente') {
            if (this.selected === square) return this.clearChoice();
            this.selected = square;
            this.showChoice();
            return;
        }
        if (this.selected === null) return;
        const from = this.selected;
        const options = this.moves().filter((m) => m.from === from && m.to === square);
        this.clearChoice();
        if (options.length === 1) this.logic.send({ type: 'MOVE', move: options[0] });
        else if (options.length === 2) this.askPromotion(options);
    }

    /** Both promoting and not are allowed: the player chooses. */
    private askPromotion(options: Move[]): void {
        const t = this.config.texts;
        const dialog = this.makeDialog({
            title: t.promoteTitle,
            message: t.promoteMessage,
            buttons: [
                { label: t.promote, value: 'yes', gold: true },
                { label: t.keep, value: 'no' },
            ],
        });
        this.openDialog(dialog, (value) => {
            const move = options.find((m) => m.promote === (value === 'yes'));
            if (move) this.logic.send({ type: 'MOVE', move });
        });
    }

    private chooseDrop(kind: number): void {
        if (this.phase() !== 'playerTurn') return;
        if (this.dropKind === kind) return this.clearChoice();
        this.selected = null;
        this.dropKind = kind;
        this.showChoice();
    }

    private clearChoice(): void {
        this.selected = null;
        this.dropKind = null;
        this.showChoice();
    }

    /** The chosen piece / kind in hand, its targets, the hand's labels and the status line. */
    private showChoice(): void {
        const moves = this.selected !== null || this.dropKind !== null ? this.moves() : [];
        const targets = moves.filter((m) => (this.selected !== null ? m.from === this.selected : m.from === null && m.drop === this.dropKind)).map((m) => m.to);
        this.p.board.commands.emit('setSelected', this.selected);
        this.p.board.commands.emit('setTargets', [...new Set(targets)]);
        const ctx = this.logic.snapshot?.context;
        if (ctx) this.showHand(ctx.pos.hands.sente);
        this.showStatus();
    }

    private showHand(hand: Hand): void {
        const t = this.config.texts;
        const p = this.p;
        p.hand.commands.emit('showOnly', HAND_KINDS.filter((k) => hand[k] > 0).map((k) => `drop:${k}`));
        for (const kind of HAND_KINDS) {
            const mark = this.dropKind === kind ? '✓' : '';
            p.hand.commands.emit('setLabel', { id: `drop:${kind}`, label: `${mark}${t.pieces.sente[kind]}${hand[kind] > 1 ? `×${hand[kind]}` : ''}` });
        }
    }

    private syncIds(ctx: ShogiContext): void {
        if (ctx.plies === this.idPlies) return;
        const last = ctx.last;
        if (ctx.plies === this.idPlies + 1 && last && this.ids.length) {
            if (last.from === null) this.ids[last.to] = `d${ctx.plies}`;
            else {
                this.ids[last.to] = this.ids[last.from];
                this.ids[last.from] = null;
            }
        } else this.ids = ctx.pos.board.map((piece, i) => (piece ? `p${i}` : null));
        this.idPlies = ctx.plies;
    }

    private pieces(ctx: ShogiContext): PointPiece[] {
        const t = this.config.texts;
        return ctx.pos.board.flatMap((piece, at) => {
            if (!piece) return [];
            const side = piece > 0 ? 'sente' : 'gote';
            const kind = kindOf(piece);
            return [{ id: this.ids[at] ?? `x${at}`, at, side: side === 'sente' ? 1 : 2, label: t.pieces[side][kind] ?? '?', flip: side === 'gote', accent: kind > PROMOTED } as PointPiece];
        });
    }

    private showStatus(): void {
        const ctx = this.logic.snapshot?.context;
        const t = this.config.texts;
        const phase = this.phase();
        const text = phase === 'playerTurn' ? (this.dropKind !== null ? t.dropping : this.selected !== null ? t.chosen : ctx?.check ? t.check : t.yourTurn) : phase === 'botTurn' ? t.botTurn : '';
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
        this.syncIds(ctx);
        p.board.commands.emit('setPieces', this.pieces(ctx));
        const last = ctx.last;
        p.board.commands.emit('setLast', last ? { from: last.from ?? last.to, to: last.to } : null);
        p.board.commands.emit('setCheck', ctx.check && !ctx.result ? kingOf(ctx.pos.board, ctx.turn) : null);
        p.board.commands.emit('setInteractive', phase === 'playerTurn');
        if (phase !== 'playerTurn' && (this.selected !== null || this.dropKind !== null)) this.clearChoice();
        p.you.commands.emit('setScore', String(ctx.score.won));
        p.bot.commands.emit('setScore', String(ctx.score.lost));
        const gote = HAND_KINDS.filter((k) => ctx.pos.hands.gote[k] > 0).map((k) => `${t.pieces.gote[k]}${ctx.pos.hands.gote[k] > 1 ? ctx.pos.hands.gote[k] : ''}`);
        p.botHand.commands.emit('setText', `${t.botHand}: ${gote.join('  ')}`);
        this.setShown(p.botHand, gote.length > 0);
        this.showHand(ctx.pos.hands.sente);
        this.showStatus();
    }
}
