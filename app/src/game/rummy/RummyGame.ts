import type { CardData, Modal, Settings } from '../../components';
import { cardCode } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, handWidth, isWide } from '../base/FrameLayout';
import { DEFAULT_RUMMY_CONFIG, type RummyConfig } from './config';
import { RummyFactory, type RummyComponents } from './RummyFactory';
import type { RummyLogic } from './RummyLogic';
import { canDiscard, canKnock } from './moves';
import { arrange, deadwood, same, sortForShow, type Seat } from './rules';
import type { RummyEmitted, RummyPhase } from './types';

export interface RummyCommands {
    restart: void;
}

export interface RummyOutput {
    phase: RummyPhase;
    dealt: void;
    drew: Seat;
    discarded: Seat;
    knocked: { you: boolean };
    handEnd: { win: boolean };
    gameOver: { win: boolean };
}

type Emitted<T extends RummyEmitted['type']> = Extract<RummyEmitted, { type: T }>;

const SUIT_MARK: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const cardName = (c: CardData) => `${c.rank}${SUIT_MARK[c.suit]}`;
const NOTE_MS = 2600;

interface Spot {
    x: number;
    y: number;
}

/** Positions on the 400 × 760 phone frame (piles and portraits: their centre; the rest: centre top). */
const TALL = { frame: { width: 400, height: 760 }, menu: { x: 10, y: 8 }, header: 22, georgi: { x: 200, y: 92 } as Spot, georgiHand: 150, stock: { x: 130, y: 300 } as Spot, discard: { x: 270, y: 300 } as Spot, hint: 404, you: { x: 200, y: 470 } as Spot, hand: 530, actions: 690 };
const WIDE = { frame: WIDE_FRAME, menu: { x: 18, y: 14 }, header: 24, georgi: { x: 600, y: 96 } as Spot, georgiHand: 150, stock: { x: 520, y: 300 } as Spot, discard: { x: 680, y: 300 } as Spot, hint: 400, you: { x: 380, y: 520 } as Spot, hand: 450, actions: 600 };

/**
 * „Руми“ (gin rummy) against Георги: draw a card (the stock or the discard pile's top), throw one; melds are sorted
 * to the front of your hand by themselves. Knock with 10 or less unmatched, gin with none; the defender lays off,
 * the lower deadwood scores the difference (an undercut +25, gin +25). First to 100.
 * The factory builds the components and the logic; this class connects them.
 */
export class RummyGame extends Game<RummyConfig, RummyCommands, RummyOutput> {
    private source: 'stock' | 'discard' = 'stock';
    private readonly factory: RummyFactory;
    private parts!: RummyComponents;
    private logic!: RummyLogic;
    private size: SceneSize = { width: 400, height: 760 };
    private dialog: Modal | null = null;
    private rulesNext = false;
    /** The card chosen to throw. */
    private chosen: CardData | null = null;
    private note = '';
    private noteTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly shown = new Map<string, string>();

    constructor(settings: Settings<RummyConfig> | undefined, host: GameHost) {
        super('Rummy', DEFAULT_RUMMY_CONFIG, settings, host);
        this.factory = new RummyFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) this.parts.hand.matchFan(this.parts.georgiHand);
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindInput();
        this.bindAnnouncements();
        this.listen(this.logic.state$, () => this.refresh());
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        if (this.noteTimer) clearTimeout(this.noteTimer);
        this.closeDialog();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.shown.clear();
        this.parts.banner.commands.emit('hide');
        this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.menu, p.header, p.georgiHand, p.georgi, p.stock, p.discard, p.hint, p.you, p.hand, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.stock.output.on('tap'), () => this.logic.send({ type: 'DRAW', from: 'stock' }));
        this.listen(p.discard.output.on('tap'), () => this.logic.send({ type: 'DRAW', from: 'discard' }));
        this.listen(p.hand.output.on('select'), (cards) => {
            this.chosen = cards[0] ?? null;
            this.refresh();
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if ((id === 'DISCARD' || id === 'KNOCK') && this.chosen) this.logic.send({ type: id, card: this.chosen });
            if (id === 'NEXT_HAND' || id === 'NEW_GAME') this.logic.send({ type: id });
        });
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends RummyEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dealt', () => {
            this.source = 'stock';
            this.parts.hand.commands.emit('setCards', []);
            this.parts.georgiHand.commands.emit('setCards', []);
            this.chosen = null;
            this.parts.banner.commands.emit('hide');
            this.notify('dealt');
        });
        on('drew', (e) => {
            this.source = e.from;
            if (e.seat === 'georgi' && e.from === 'discard') this.setNote(this.config.texts.hints.botTook.replace('{name}', this.config.names.georgi).replace('{card}', cardName(e.card)));
            this.notify('drew', e.seat);
        });
        on('discarded', (e) => {
            const p = this.parts;
            p.discard.commands.emit('arriveFrom', (e.seat === 'you' ? p.hand : p.georgiHand).cardPoint(e.card));
            if (e.seat === 'you') this.chosen = null;
            this.notify('discarded', e.seat);
        });
        on('knocked', (e) => this.notify('knocked', { you: e.seat === 'you' }));
        on('handScored', (e) => this.onScored(e));
        on('handVoid', () => this.parts.banner.commands.emit('show', { result: true, title: this.config.texts.result.void, tone: 'info' }));
        on('gameOver', (e) => {
            const win = e.winner === 'you';
            const t = this.config.texts.result;
            this.parts.banner.commands.emit('show', { title: win ? t.won : t.lost, subtitle: `${this.config.names.you} ${e.totals.you} · ${this.config.names.georgi} ${e.totals.georgi}`, tone: win ? 'success' : 'warning' });
            this.notify('gameOver', { win });
        });
    }

    /** The hands are shown: Георги's cards turn up (sorted), the banner tells who knocked and who scores. */
    private onScored({ result, hands }: Emitted<'handScored'>): void {
        const t = this.config.texts.result;
        const p = this.parts;
        p.georgiHand.commands.emit('sync', { cards: sortForShow(hands.georgi), from: p.stock.getGlobalPosition(), open: true });
        const name = this.config.names[result.knocker];
        const title = result.gin ? t.gin.replace('{name}', name) : result.undercut ? t.undercut : t.knock.replace('{name}', name);
        const subtitle = `${t.scores.replace('{name}', this.config.names[result.winner]).replace('{points}', String(result.points))} · ${t.details.replace('{k}', String(result.knockerDeadwood)).replace('{d}', String(result.defenderDeadwood))}`;
        p.banner.commands.emit('show', { title, subtitle, tone: result.winner === 'you' ? 'success' : 'warning' });
        this.notify('handEnd', { win: result.winner === 'you' });
    }

    private setNote(text: string): void {
        this.note = text;
        if (this.noteTimer) clearTimeout(this.noteTimer);
        this.noteTimer = setTimeout(() => {
            this.noteTimer = null;
            this.note = '';
            this.refresh();
        }, NOTE_MS);
        this.refresh();
    }

    // ---------------------------------------------------------------- state → what is shown

    private once(key: string, value: string, apply: () => void): void {
        if (this.shown.get(key) === value) return;
        this.shown.set(key, value);
        apply();
    }

    private refresh(): void {
        const snapshot = this.logic?.snapshot;
        if (!snapshot) return;
        const ctx = snapshot.context;
        const p = this.parts;
        const t = this.config.texts;
        const phase: RummyPhase | null = snapshot.hasTag('gameOver') ? 'gameOver' : snapshot.hasTag('handOver') ? 'handOver' : snapshot.hasTag('playing') ? 'playing' : null;
        if (phase) this.notify('phase', phase);
        const mine = snapshot.matches('playerTurn');
        const drawing = mine && ctx.step === 'draw';
        const throwing = mine && ctx.step === 'discard';
        if (this.chosen && !ctx.hands.you.some((c) => same(c, this.chosen!))) this.chosen = null;

        const header = t.header.replace('{hand}', String(ctx.handNumber)).replace('{you}', String(ctx.totals.you)).replace('{georgi}', String(ctx.totals.georgi));
        this.once('header', header, () => p.header.commands.emit('setText', header));
        // the cards: yours sorted (melds first); Георги's backs until the hand is shown
        const handKey = ctx.hands.you.map(cardCode).sort().join();
        this.once('hand', `${ctx.handNumber}:${handKey}`, () => {
            p.hand.commands.emit('sync', { cards: sortForShow(ctx.hands.you), from: p[this.source].getGlobalPosition() });
            this.chosen = null;
        });
        if (!ctx.result) this.once('georgiHand', `${ctx.handNumber}:${ctx.hands.georgi.length}`, () => p.georgiHand.commands.emit('sync', { cards: ctx.hands.georgi, from: p[this.source].getGlobalPosition() }));
        this.once('stock', `${ctx.handNumber}:${ctx.stock.length}`, () => p.stock.commands.emit('setCards', ctx.stock));
        this.once('discard', `${ctx.handNumber}:${ctx.discard.map(cardCode).join()}`, () => p.discard.commands.emit('setCards', ctx.discard));
        this.once('turn', `${ctx.turn}:${phase}`, () => {
            p.you.commands.emit('setActive', phase === 'playing' && ctx.turn === 'you');
            p.georgi.commands.emit('setActive', phase === 'playing' && ctx.turn === 'georgi');
        });
        // a card that may not be thrown (just taken) cannot be chosen
        this.once('playable', `${throwing}:${ctx.taken ? cardCode(ctx.taken) : ''}`, () => {
            p.hand.commands.emit('setDisabled', !throwing);
            p.hand.commands.emit('setPlayable', throwing && ctx.taken ? ctx.hands.you.filter((c) => !same(c, ctx.taken!)).map(cardCode) : null);
            if (!throwing) p.hand.commands.emit('clearSelection');
        });

        const chosen = throwing && this.chosen && canDiscard(ctx, 'you', this.chosen) ? this.chosen : null;
        const after = chosen ? deadwood(ctx.hands.you.filter((c) => !same(c, chosen))) : null;
        const knockable = !!chosen && canKnock(ctx, 'you', chosen);
        let hint = '';
        if (drawing) hint = t.hints.draw;
        else if (throwing) hint = after === null ? t.hints.discard.replace('{points}', String(arrange(ctx.hands.you).points)) : knockable ? t.hints.canKnock.replace('{points}', String(after)) : t.hints.chosen.replace('{points}', String(after));
        else if (phase === 'playing') hint = t.hints.botTurn.replace('{name}', this.config.names.georgi);
        else if (phase === 'handOver') hint = t.hints.handOver;
        else if (phase === 'gameOver') hint = t.hints.gameOver;
        if (this.note && phase === 'playing') hint = this.note;
        this.once('hint', hint, () => p.hint.commands.emit('setText', hint));

        const actions = throwing ? ['DISCARD', 'KNOCK'] : phase === 'handOver' ? ['NEXT_HAND'] : phase === 'gameOver' ? ['NEW_GAME'] : [];
        this.once('actions', actions.join(), () => p.actions.commands.emit('showOnly', actions));
        this.once('discardOk', String(!!chosen), () => p.actions.commands.emit('setEnabled', { id: 'DISCARD', enabled: !!chosen }));
        this.once('knockOk', String(knockable), () => p.actions.commands.emit('setEnabled', { id: 'KNOCK', enabled: knockable }));
        const knockLabel = after === 0 ? t.actions.gin : t.actions.knock;
        this.once('knockLabel', knockLabel, () => p.actions.commands.emit('setLabel', { id: 'KNOCK', label: knockLabel }));
        this.once('nextOk', String(phase === 'handOver' && ctx.winner === null), () => p.actions.commands.emit('setEnabled', { id: 'NEXT_HAND', enabled: phase === 'handOver' && ctx.winner === null }));
    }

    // ---------------------------------------------------------------- the menu

    private openMenu(message = ''): void {
        const m = this.config.texts.menu;
        this.openDialog(this.factory.dialog({ title: m.title, message, buttons: [{ label: m.newGame, value: 'new', gold: true }, { label: m.rules, value: 'rules' }, { label: m.back, value: 'back' }] }), (value) => {
            if (value === 'new') this.restart();
            if (value === 'rules') this.rulesNext = true;
        });
    }

    private openDialog(dialog: Modal, onChoice: (value: string) => void): void {
        if (this.dialog) {
            dialog.destroy({ children: true });
            return;
        }
        this.dialog = dialog;
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            if (this.rulesNext) {
                this.rulesNext = false;
                this.openMenu(this.config.texts.rules);
            }
        });
    }

    private closeDialog(dialog: Modal | null = this.dialog): void {
        if (!dialog) return;
        if (this.dialog === dialog) this.dialog = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        this.size = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width: size.width, height: size.height });
        this.dialog?.commands.emit('setScreen', size);
        const L = isWide(size) ? WIDE : TALL;
        const { place, center, scale } = fitFrame(size, L.frame);
        const cx = L.frame.width / 2;
        place(p.menu, L.menu.x, L.menu.y);
        center(p.header, cx, L.header);
        place(p.georgi, L.georgi.x, L.georgi.y);
        center(p.georgiHand, L.georgi.x, L.georgiHand);
        place(p.stock, L.stock.x, L.stock.y);
        place(p.discard, L.discard.x, L.discard.y);
        place(p.banner, cx, L.stock.y);
        center(p.hint, cx, L.hint);
        place(p.you, L.you.x, L.you.y);
        if (!this.spectating) p.hand.commands.emit('setMaxWidth', handWidth(size, scale));
        center(p.hand, cx, L.hand);
        center(p.actions, cx, L.actions);
    }
}
