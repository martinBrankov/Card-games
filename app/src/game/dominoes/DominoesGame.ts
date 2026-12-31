import type { FaceDown } from '../online/hiding';
import type { DominoEnd, Modal, Settings } from '../../components';
import type { GameHost } from '../base/GameHost';
import { PuzzleGame } from '../puzzle-kit/PuzzleGame';
import type { PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import { DominoesFactory, type DominoesComponents } from './DominoesFactory';
import type { DominoesLogic } from './DominoesLogic';
import { DEFAULT_DOMINOES_CONFIG, type DominoesConfig } from './config';
import { fits, handPips, legalMoves, tileId, tileOf } from './rules';
import type { DominoesEmitted, DominoesPhase } from './types';

export interface DominoesCommands {
    restart: void;
}

export interface DominoesOutput {
    phase: DominoesPhase;
    played: { side: string };
    drew: void;
    denied: void;
    roundOver: { won: boolean };
    over: { won: boolean };
}

type Emitted<T extends DominoesEmitted['type']> = Extract<DominoesEmitted, { type: T }>;

/**
 * „Домино“ against Георги: the line (`DominoLine`, a snake on felt) and the player's tiles (`DominoHand`).
 * A tap on a playable tile plays it; a tile that fits both ends lights them and waits for a tap on one.
 * Without a move: „Вземи от купа“ / „Пас“. Rounds to 100 points.
 */
export class DominoesGame extends PuzzleGame<DominoesConfig, DominoesCommands, DominoesOutput> {
    private readonly factory: DominoesFactory;
    private logic!: DominoesLogic;
    /** A tile that fits both ends, waiting for the end. */
    private selected: string | null = null;
    /** What Георги just did (shown while it is the player's turn again). */
    private note = '';

    constructor(settings: Settings<DominoesConfig> | undefined, host: GameHost) {
        super('Dominoes', DEFAULT_DOMINOES_CONFIG, settings, host);
        this.factory = new DominoesFactory(host, this.config);
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    private get p(): DominoesComponents {
        return this.parts as DominoesComponents;
    }

    protected screen(): DominoesComponents {
        const parts = this.factory.createComponents();
        if (this.spectating) parts.hand.visible = false;
        return parts;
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

    private phase(): DominoesPhase | null {
        const s = this.logic.snapshot;
        return s ? (['playerTurn', 'botTurn', 'roundOver', 'over'] as const).find((p) => s.hasTag(p)) ?? null : null;
    }

    protected wire(): void {
        const p = this.p;
        const t = this.config.texts;
        this.logic = this.factory.createLogic();
        this.listen(p.hand.output.on('tap'), (id) => this.tapTile(id));
        this.listen(p.line.output.on('end'), (end) => this.playOn(end));
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'DRAW') this.logic.send({ type: 'DRAW' });
            if (id === 'PASS') this.logic.send({ type: 'PASS' });
            if (id === 'NEXT') this.logic.send({ type: 'NEXT' });
            if (id === 'NEW') this.newGame(this.level);
        });
        const on = <T extends DominoesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('started', () => {
            this.hideBanner();
            this.note = '';
            this.choose(null);
        });
        on('played', (e) => {
            if (e.side === 'bot') this.note = '';
            this.notify('played', { side: e.side });
        });
        on('drew', (e) => {
            if (e.side === 'bot') this.note = t.botDrew;
            this.notify('drew');
        });
        on('passed', (e) => {
            if (e.side === 'bot') this.note = t.botPassed;
        });
        on('denied', () => this.notify('denied'));
        on('roundOver', (e) => {
            const r = e.result;
            const title = r.winner === 'player' ? t.roundWon : r.winner === 'bot' ? t.roundLost : t.blocked;
            this.showBanner({ title: title.replace('{points}', String(r.points)), subtitle: t.botLeft.replace('{pips}', String(handPips(e.botHand))), tone: r.winner === 'player' ? 'success' : r.winner === 'bot' ? 'danger' : 'info' });
            this.notify('roundOver', { won: r.winner === 'player' });
        });
        on('matchOver', (e) => {
            const title = e.winner === 'player' ? t.matchWon : t.matchLost;
            this.showBanner({ title, subtitle: t.finalScore.replace('{you}', String(e.scores.player)).replace('{bot}', String(e.scores.bot)), tone: e.winner === 'player' ? 'success' : 'danger' });
            this.notify('over', { won: e.winner === 'player' });
        });
        this.listen(this.logic.state$, () => this.showState());
    }

    /** A tap on a tile: one end – play; both – light the ends; the chosen one again – put it back. */
    private tapTile(id: string): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx || this.phase() !== 'playerTurn') return;
        if (this.selected === id) return this.choose(null);
        const ends = fits(tileOf(id), ctx.line);
        if (!ends.length) {
            this.notify('denied');
            return;
        }
        if (ends.length === 1) {
            this.choose(null);
            this.logic.send({ type: 'PLAY', id, end: ends[0] });
            return;
        }
        this.choose(id);
    }

    private playOn(end: DominoEnd): void {
        const id = this.selected;
        if (!id) return;
        this.choose(null);
        this.logic.send({ type: 'PLAY', id, end });
    }

    private choose(id: string | null): void {
        this.selected = id;
        this.p.hand.commands.emit('setSelected', id);
        this.p.line.commands.emit('setEnds', id ? ['left', 'right'] : []);
        this.showStatus();
    }

    private showStatus(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const t = this.config.texts;
        const phase = this.phase();
        let text = '';
        if (phase === 'playerTurn') {
            const moves = legalMoves(ctx.hands.player, ctx.line).length;
            if (this.selected) text = t.chooseEnd;
            else if (!ctx.line.length) text = t.lead;
            else if (!moves) text = ctx.boneyard.length ? t.mustDraw : t.mustPass;
            else text = (this.note ? `${this.note} · ` : '') + t.yourTurn.replace('{n}', String(ctx.hands.bot.length));
        } else if (phase === 'botTurn') text = this.note || t.botTurn;
        this.p.status.commands.emit('setText', text);
    }

    private showState(): void {
        const s = this.logic.snapshot;
        if (!s) return;
        const ctx = s.context;
        const t = this.config.texts;
        const p = this.p;
        const phase = this.phase();
        if (phase) this.notify('phase', phase);
        this.showTurn(phase);
        p.line.commands.emit('setLine', ctx.line);
        p.line.commands.emit('setLast', ctx.last);
        p.hand.commands.emit('setTiles', ctx.hands.player.map((tile) => ({ id: tileId(tile), a: tile.a, b: tile.b, hidden: (tile as FaceDown).hidden })));
        const mine = phase === 'playerTurn';
        const moves = mine ? legalMoves(ctx.hands.player, ctx.line).map((m) => m.id) : null;
        p.hand.commands.emit('setPlayable', moves ? [...new Set(moves)] : null);
        p.hand.commands.emit('setInteractive', mine);
        if (!mine && this.selected) this.choose(null);
        p.you.commands.emit('setScore', String(ctx.scores.player));
        p.bot.commands.emit('setScore', String(ctx.scores.bot));
        p.pile.commands.emit('setText', `${t.pile} ${ctx.boneyard.length}`);
        const noMove = mine && !moves?.length;
        const shown = phase === 'over' ? ['NEW'] : phase === 'roundOver' ? ['NEXT'] : noMove ? [ctx.boneyard.length ? 'DRAW' : 'PASS'] : [];
        p.actions.commands.emit('showOnly', shown);
        this.showStatus();
    }
}
