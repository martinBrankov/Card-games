import type { FaceDown } from '../online/hiding';
import { distinctUntilChanged, map } from 'rxjs';
import type { Modal, PictureCardData, Settings } from '../../components';
import { Game } from '../base/Game';
import { showTaken } from '../base/emptySeats';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import type { GameHost, SceneSize } from '../base/GameHost';
import type { RunesEmitted, RunesLogic, RunesPhase } from './RunesLogic';
import { ACTION, RUNES_LOOK, RunesFactory, type RunesComponents } from './RunesFactory';
import { DEFAULT_RUNES_CONFIG, fill, type RunesConfig } from './config';
import { canDraw, legalIds, topCard } from './moves';
import { HUMAN, SEATS, faceOf } from './rules';
import type { RuneCard, RuneSeat, RunesContext } from './types';

export interface RunesCommands {
    /** A new round: new deal, pending bot moves cancelled. */
    restart: void;
}

export interface RunesOutput {
    phase: RunesPhase;
    dealt: void;
    played: { seat: RuneSeat; special: boolean };
    drew: { seat: RuneSeat };
    roundOver: { winner: RuneSeat | null; win: boolean };
}

type Snapshot = NonNullable<RunesLogic['snapshot']>;

const PHASES: RunesPhase[] = ['humanTurn', 'humanEcho', 'botTurn', 'roundOver'];
/** The portrait table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 760 } as const;
const NOTE_MS = 1400;

/** What a card shows: its id and the name of its picture. */
const view = (card: RuneCard): PictureCardData => ({ id: card.id, face: faceOf(card), hidden: (card as FaceDown).hidden });

/**
 * „Руни“ – you against three bots: match the colour or the symbol, „Печат“ and „Ехо“ change the round.
 * The factory builds the components and the logic; this class connects them:
 * - hand taps → `PLAY`, „Тегли“ / the draw pile → `DRAW`, „Край на хода“ → `END_TURN`, menu → `NEW_ROUND`
 * - logic announcements (dealt, played, drew, reshuffled, round over) → component commands
 * - logic state → playable cards, buttons, counts, turn glow, status line
 */
export class RunesGame extends Game<RunesConfig, RunesCommands, RunesOutput> {
    private readonly factory: RunesFactory;
    private parts!: RunesComponents;
    private logic!: RunesLogic;
    private size: SceneSize = { width: 390, height: 796 };
    /** Delayed things of the running round; cleared by a new round. */
    /** Short notes on a seat („Пропуска“) on top of its normal status. */
    private readonly notes = new Map<RuneSeat, string>();
    private dialog: Modal | null = null;

    constructor(settings: Settings<RunesConfig> | undefined, host: GameHost) {
        super('Runes', DEFAULT_RUNES_CONFIG, settings, host);
        this.factory = new RunesFactory(host, this.config);
        this.onCommand('restart', () => this.newRound());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) this.parts.hand.renderable = false;
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindInput();
        this.bindAnnouncements();
        this.bindState();
    }

    protected run(): void {
        this.logic.start({ botDelay: this.config.botDelay });
    }

    protected teardown(): void {
        this.closeDialog();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    /** A clean table and a new deal; late moves and notes of the old round are dropped. */
    private newRound(): void {
        if (!this.isRunning) return;
        this.cancelDelays();
        this.notes.clear();
        this.closeDialog();
        this.parts.banner.commands.emit('hide');
        this.logic.send({ type: 'NEW_ROUND' });
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, ...p.seats, p.playerSeat, p.status, p.drawPile, p.discard, p.hand, p.actions, p.menu, p.banner];
    }

    private seatPart(seat: RuneSeat) {
        return seat === HUMAN ? this.parts.playerSeat : this.parts.seats[seat - 1];
    }


    private get context(): RunesContext | null {
        return this.logic.snapshot?.context ?? null;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const { hand, actions, menu, drawPile, discard } = this.parts;
        this.listen(hand.output.on('tap'), (card) => this.logic.send({ type: 'PLAY', seat: HUMAN, id: card.id }));
        this.listen(hand.output.on('play'), ({ card, from }) => discard.commands.emit('receive', { card, from }));
        this.listen(drawPile.output.on('tap'), () => !this.dialog && this.logic.send({ type: 'DRAW', seat: HUMAN }));
        this.listen(actions.output.on('action'), (id) => {
            if (id === ACTION.draw) this.logic.send({ type: 'DRAW', seat: HUMAN });
            else if (id === ACTION.endTurn) this.logic.send({ type: 'END_TURN', seat: HUMAN });
            else if (id === ACTION.newRound) this.newRound();
        });
        this.listen(menu.output.on('action'), () => this.openMenu());
        this.useMenu(menu, () => this.openMenu());
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const logic = this.logic;
        this.listen(logic.on$('dealt'), (e) => this.onDealt(e));
        this.listen(logic.on$('played'), (e) => this.onPlayed(e));
        this.listen(logic.on$('drew'), (e) => this.onDrew(e));
        this.listen(logic.on$('skipped'), ({ seat }) => this.note(seat, fill(this.config.texts.skip, { name: this.config.names[seat] })));
        this.listen(logic.on$('reshuffled'), () => this.syncDiscard());
        this.listen(logic.on$('roundOver'), (e) => this.onRoundOver(e));
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ hands, discard, drawPile }: Snapshot['context']): void {
        const p = this.parts;
        if (!this.spectating) p.hand.commands.emit('setCards', hands[HUMAN].map(view));
        p.discard.commands.emit('setCards', discard.map(view));
        p.drawPile.commands.emit('setCount', drawPile.length);
    }

    private onDealt({ hands, top, drawCount }: Extract<RunesEmitted, { type: 'dealt' }>): void {
        const p = this.parts;
        if (!this.spectating) p.hand.commands.emit('setCards', hands[HUMAN].map(view));
        p.discard.commands.emit('setCards', [view(top)]);
        p.drawPile.commands.emit('setCount', drawCount);
        this.notify('dealt');
    }

    private onPlayed({ seat, card }: Extract<RunesEmitted, { type: 'played' }>): void {
        if (seat === HUMAN && !this.spectating) this.parts.hand.commands.emit('play', card.id);
        else {
            const part = this.seatPart(seat);
            const from = part.toGlobal({ x: part.layoutWidth / 2, y: 40 });
            this.parts.discard.commands.emit('receive', { card: view(card), from });
        }
        this.notify('played', { seat, special: card.symbol === 'seal' || card.symbol === 'echo' });
    }

    private onDrew({ seat, card }: Extract<RunesEmitted, { type: 'drew' }>): void {
        if (seat === HUMAN && !this.spectating) this.parts.hand.commands.emit('add', { card: view(card), from: this.parts.drawPile.toGlobal({ x: 0, y: 0 }), flip: true });
        this.notify('drew', { seat });
    }

    /** After a reshuffle only the top card stays on the open pile. */
    private syncDiscard(): void {
        const top = this.context && topCard(this.context);
        if (top) this.parts.discard.commands.emit('setCards', [view(top)]);
    }

    private onRoundOver({ winner }: Extract<RunesEmitted, { type: 'roundOver' }>): void {
        const t = this.config.texts;
        const title = winner === null ? t.tie : winner === HUMAN ? t.winnerYou : fill(t.winner, { name: this.config.names[winner] });
        this.parts.banner.commands.emit('show', { title, result: true, tone: winner === HUMAN ? 'success' : winner === null ? 'info' : 'danger' });
        this.notify('roundOver', { winner, win: winner === HUMAN });
        // the last card lands first, then the result with „Нов рунд“
        this.afterDelay(900, () => this.openDialog(this.factory.dialog({ title, buttons: [{ label: t.newRound, value: 'new', primary: true }], dismiss: 'close' }), (v) => v === 'new' && this.newRound()));
    }

    /** A short note on a seat, then back to its normal status. */
    private note(seat: RuneSeat, text: string): void {
        this.notes.set(seat, text);
        this.refreshSeats();
        this.afterDelay(NOTE_MS, () => {
            this.notes.delete(seat);
            this.refreshSeats();
        });
    }

    // ---------------------------------------------------------------- dialogs

    private openMenu(): void {
        const t = this.config.texts;
        this.openDialog(
            this.factory.dialog({
                title: t.menu,
                dismiss: 'close',
                buttons: [
                    { label: t.newRound, value: 'new', primary: true },
                    { label: t.rules, value: 'rules' },
                    { label: t.close, value: 'close' },
                ],
            }),
            (value) => {
                if (value === 'new') this.newRound();
            },
        );
    }

    private openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        this.closeDialog();
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => this.closeDialog(dialog));
        this.refreshControls();
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
        if (this.parts && !this.destroyed) this.refreshControls();
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const state$ = this.logic.state$;
        this.listen(state$.pipe(map((s) => s.context.empty.join()), distinctUntilChanged()), () => showTaken(this.context?.empty ?? [], SEATS.map((seat) => this.seatPart(seat))));
        this.listen(state$.pipe(map(phaseOf), distinctUntilChanged()), (phase) => phase && this.notify('phase', phase));
        this.listen(state$.pipe(map((s) => s.context.hands.map((h) => h.length).join()), distinctUntilChanged()), () => this.refreshSeats());
        this.listen(state$.pipe(map((s) => s.context.drawPile.length), distinctUntilChanged()), (n) => this.parts.drawPile.commands.emit('setCount', n));
        this.listen(state$.pipe(map(stateKey), distinctUntilChanged()), () => {
            this.refreshControls();
            this.refreshStatus();
        });
    }

    /** Counts on every seat, „Последна карта“, the turn glow. */
    private refreshSeats(): void {
        const ctx = this.context;
        if (!ctx) return;
        const over = ctx.winner !== null || ctx.tie;
        for (const seat of SEATS) {
            const part = this.seatPart(seat);
            const count = ctx.hands[seat].length;
            part.commands.emit('setCardCount', count);
            part.commands.emit('setStatus', this.notes.get(seat) ?? (count === 1 && !over ? this.config.texts.lastCard : ''));
            part.commands.emit('setActive', { active: !over && seat === ctx.turn });
        }
    }

    /** Your hand, the draw pile and the buttons: active only on your move and without a dialog. */
    private refreshControls(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const ctx = snapshot.context;
        const phase = phaseOf(snapshot);
        const mine = (phase === 'humanTurn' || phase === 'humanEcho') && !this.dialog;
        const { hand, actions, drawPile } = this.parts;
        hand.commands.emit('setDisabled', !mine);
        hand.commands.emit('setPlayable', mine ? legalIds(ctx, HUMAN) : []);
        const drawable = mine && canDraw(ctx, HUMAN);
        drawPile.commands.emit('setHighlight', drawable ? RUNES_LOOK.accent : null);
        if (phase === 'roundOver') actions.commands.emit('showOnly', [ACTION.newRound]);
        else if (phase === 'humanEcho') actions.commands.emit('showOnly', [ACTION.endTurn]);
        else actions.commands.emit('showOnly', [ACTION.draw]);
        actions.commands.emit('setEnabled', { id: ACTION.draw, enabled: drawable });
        actions.commands.emit('setEnabled', { id: ACTION.endTurn, enabled: mine });
        this.refreshSeats();
    }

    /** „Твой ход“, „Печат · само …“, „Ехо · …“, whose move it is, the result. */
    private refreshStatus(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const ctx = snapshot.context;
        const t = this.config.texts;
        const phase = phaseOf(snapshot);
        let text = '';
        if (phase === 'roundOver') text = ctx.tie ? t.tie : ctx.winner === HUMAN ? t.winnerYou : fill(t.winner, { name: this.config.names[ctx.winner ?? 1] });
        else if (phase === 'humanEcho') text = t.echo;
        else if (ctx.seal) text = fill(t.seal, { color: this.config.colors[ctx.seal] }) + (phase === 'humanTurn' && canDraw(ctx, HUMAN) ? ` · ${t.drawHint}` : '');
        else if (phase === 'humanTurn') text = canDraw(ctx, HUMAN) ? t.noMove : ctx.hands[HUMAN].length === 1 ? `${t.yourTurn} · ${t.lastCard}` : t.yourTurn;
        else text = fill(t.botTurn, { name: this.config.names[ctx.turn] });
        this.parts.status.commands.emit('setText', text);
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', size);
        p.backdrop.commands.emit('setTexts', { title: size.topInset ? '' : this.config.texts.title, subtitle: this.config.texts.subtitle });
        this.dialog?.commands.emit('setScreen', size);
        if (isWide(size)) return this.layoutWide(size);
        const { place, center } = fitFrame(size, FRAME);
        p.hand.commands.emit('setMaxWidth', 384);
        p.seats.forEach((seat, i) => place(seat, 70 + i * 130 - seat.layoutWidth / 2, 72));
        place(p.status, size.topInset ? (FRAME.width - p.status.layoutWidth) / 2 : 10, 214);
        place(p.menu, FRAME.width - p.menu.layoutWidth - 8, 217);
        place(p.drawPile, 125, 350);
        place(p.discard, 275, 350);
        place(p.banner, FRAME.width / 2, 350);
        place(p.hand, (FRAME.width - p.hand.layoutWidth) / 2, 462);
        if (this.spectating) center(p.playerSeat, FRAME.width / 2, 510);
        else place(p.playerSeat, 10, 603);
        center(p.actions, FRAME.width / 2 + 56, 640);
    }

    /** Wide frame (desktop, a phone held sideways): bots on top, the table in the middle, a wide hand. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        const mid = WIDE_FRAME.width / 2;
        p.hand.commands.emit('setMaxWidth', 860);
        p.seats.forEach((seat, i) => place(seat, mid - 300 + i * 300 - seat.layoutWidth / 2, 70));
        place(p.status, mid - p.status.layoutWidth / 2 - (size.topInset ? 0 : 50), 196);
        place(p.menu, mid + p.status.layoutWidth / 2 - 42, 199);
        place(p.drawPile, mid - 90, 330);
        place(p.discard, mid + 90, 330);
        place(p.banner, mid, 330);
        place(p.hand, mid - p.hand.layoutWidth / 2, 440);
        if (this.spectating) center(p.playerSeat, mid, 460);
        else place(p.playerSeat, 30, 460);
        center(p.actions, mid, 596);
    }
}

function phaseOf(snapshot: Snapshot): RunesPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}

/** Everything the controls and the status line depend on. */
function stateKey(snapshot: Snapshot): string {
    const c = snapshot.context;
    return `${phaseOf(snapshot)}|${c.round}|${c.turn}|${c.seal}|${c.echo}|${c.winner}|${c.tie}|${c.discard.length}|${c.hands[HUMAN].map((x) => x.id).join()}`;
}
