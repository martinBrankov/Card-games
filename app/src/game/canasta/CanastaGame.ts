import type { FaceDown } from '../online/hiding';
import type { CardData, MeldView, Modal, Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { message } from '../base/messages';
import { WIDE_FRAME, fitFrame, handWidth, isWide } from '../base/FrameLayout';
import { DEFAULT_CANASTA_CONFIG, type CanastaConfig } from './config';
import { CanastaFactory, type CanastaComponents } from './CanastaFactory';
import type { CanastaLogic } from './CanastaLogic';
import { canAdd, canMeld, canThrow, minimumFor } from './moves';
import { isCanasta, isNatural, sortHand, sumValue, type CCard, type Meld, type Seat } from './rules';
import type { CanastaContext, CanastaEmitted, CanastaPhase } from './types';

export interface CanastaCommands {
    restart: void;
}

export interface CanastaOutput {
    phase: CanastaPhase;
    dealt: void;
    drew: Seat;
    melded: { canasta: boolean };
    discarded: Seat;
    refused: void;
    handEnd: { win: boolean };
    gameOver: { win: boolean };
}

type Emitted<T extends CanastaEmitted['type']> = Extract<CanastaEmitted, { type: T }>;
const NOTE_MS = 2400;

interface Spot {
    x: number;
    y: number;
}

/** Positions on the 400 × 700 phone frame (portrait, piles: their centre; melds: top-left; the rest: centre top). */
const TALL = { frame: { width: 400, height: 700 }, menu: { x: 10, y: 8 }, message: 6, georgi: { x: 54, y: 100 } as Spot, georgiMelds: { x: 108, y: 58 } as Spot, stock: { x: 144, y: 246 } as Spot, pile: { x: 256, y: 246 } as Spot, myMelds: { x: 10, y: 324 } as Spot, hand: 482, you: { x: 44, y: 640 } as Spot, actions: { x: 236, y: 622 } as Spot };
const WIDE = { frame: WIDE_FRAME, menu: { x: 18, y: 14 }, message: 8, georgi: { x: 420, y: 100 } as Spot, georgiMelds: { x: 480, y: 60 } as Spot, stock: { x: 540, y: 250 } as Spot, pile: { x: 660, y: 250 } as Spot, myMelds: { x: 410, y: 328 } as Spot, hand: 482, you: { x: 340, y: 528 } as Spot, actions: { x: 600, y: 620 } as Spot };

/**
 * „Канаста“ for two: you against Георги. Draw two cards (tap the stock) or take the pile (tap it), lay melds (choose
 * the cards, „Нова комбинация“, or tap one of your melds to add them), throw one card. Canastas of seven score
 * 500 / 300, going out needs one; the game is to 2500. The factory builds the components and the logic.
 */
export class CanastaGame extends Game<CanastaConfig, CanastaCommands, CanastaOutput> {
    private source: 'pile' | 'stock' = 'stock';
    private melding = false;
    private readonly factory: CanastaFactory;
    private parts!: CanastaComponents;
    private logic!: CanastaLogic;
    private size: SceneSize = { width: 400, height: 700 };
    private dialog: Modal | null = null;
    private rulesNext = false;
    /** The chosen cards (their ids) and the hand as shown (sorted). */
    private chosen: string[] = [];
    private handShown: CCard[] = [];
    private note = '';
    private noteTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly shown = new Map<string, string>();

    constructor(settings: Settings<CanastaConfig> | undefined, host: GameHost) {
        super('Canasta', DEFAULT_CANASTA_CONFIG, settings, host);
        this.factory = new CanastaFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents(this.spectating);
        if (this.spectating) this.parts.hand.renderable = false;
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
        return [p.backdrop, p.menu, p.message, p.georgi, p.georgiMelds, p.stock, p.pile, p.myMelds, p.hand, p.you, p.actions, p.banner];
    }

    private get ctx(): CanastaContext | null {
        return this.logic?.snapshot?.context ?? null;
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.stock.output.on('tap'), () => this.logic.send({ type: 'DRAW_STOCK' }));
        this.listen(p.pile.output.on('tap'), () => this.logic.send({ type: 'TAKE_PILE' }));
        this.listen(p.hand.output.on('select'), (cards) => {
            this.chosen = this.idsOf(cards);
            this.refresh();
        });
        this.listen(p.myMelds.output.on('tap'), (id) => {
            const ctx = this.ctx;
            const meld = ctx?.table.melds.you.find((m) => `m:${m.rank}` === id);
            if (meld && this.chosen.length) this.logic.send({ type: 'ADD', rank: meld.rank, ids: this.chosen });
        });
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'MELD') this.logic.send({ type: 'MELD', ids: this.chosen });
            if (id === 'DISCARD' && this.chosen.length === 1) this.logic.send({ type: 'DISCARD', id: this.chosen[0] });
            if (id === 'NEXT_HAND' || id === 'NEW_GAME') this.logic.send({ type: id });
        });
    }

    /** The hand's cards (with their ids) for the chosen ones (two decks: the same card may be there twice). */
    private idsOf(cards: readonly CardData[]): string[] {
        const hand = this.handShown;
        const used = new Set<string>();
        const ids: string[] = [];
        for (const c of cards) {
            const match = hand.find((h) => h.rank === c.rank && h.suit === c.suit && !used.has(h.id));
            if (match) {
                used.add(match.id);
                ids.push(match.id);
            }
        }
        return ids;
    }


    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends CanastaEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const t = this.config.texts;
        on('dealt', () => {
            this.parts.hand.commands.emit('setCards', []);
            this.source = 'stock';
            this.melding = false;
            this.chosen = [];
            this.parts.banner.commands.emit('hide');
            this.notify('dealt');
        });
        on('drew', (e) => {
            const p = this.parts;
            this.source = e.pile ? 'pile' : 'stock';
            if (e.seat === 'georgi') p.hand.commands.emit('transfer', { from: p[this.source].getGlobalPosition(), to: p.georgi.getGlobalPosition(), count: e.count });
            this.notify('drew', e.seat);
        });
        on('melded', (e) => {
            const p = this.parts;
            if (e.seat === 'you') this.melding = true;
            else p.hand.commands.emit('transfer', { from: p.georgi.getGlobalPosition(), to: p.georgiMelds.toGlobal({ x: p.georgiMelds.layoutWidth / 2, y: 20 }) });
            this.chosen = [];
            this.notify('melded', { canasta: e.canasta });
        });
        on('discarded', (e) => {
            const p = this.parts;
            p.pile.commands.emit('arriveFrom', e.seat === 'you' ? p.hand.cardPoint(e.card) : p.georgi.getGlobalPosition());
            if (e.seat === 'you') this.chosen = [];
            this.notify('discarded', e.seat);
        });
        on('refused', () => {
            this.setNote(t.hints.refused);
            this.notify('refused');
        });
        on('handScored', (e) => {
            const line = (seat: Seat) => {
                const s = e.scores[seat];
                return t.result.line.replace('{name}', this.config.names[seat]).replace('{total}', s.total >= 0 ? `+${s.total}` : String(s.total)).replace('{melds}', String(s.melds)).replace('{canastas}', String(s.canastas)).replace('{red}', String(s.redThrees)).replace('{hand}', String(s.inHand));
            };
            const title = e.out ? t.result.out.replace('{name}', this.config.names[e.out]) : t.result.stockGone;
            this.parts.banner.commands.emit('show', { title, subtitle: `${line('you')}\n${line('georgi')}`, tone: e.scores.you.total >= e.scores.georgi.total ? 'success' : 'warning' });
            this.notify('handEnd', { win: e.scores.you.total >= e.scores.georgi.total });
        });
        on('gameOver', (e) => {
            const win = e.winner === 'you';
            this.parts.banner.commands.emit('show', { title: win ? t.result.won : t.result.lost, subtitle: `${this.config.names.you} ${e.totals.you} · ${this.config.names.georgi} ${e.totals.georgi}`, tone: win ? 'success' : 'warning' });
            this.notify('gameOver', { win });
        });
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

    /** A seat's melds for the meld row: red threes first, then the melds (a canasta squared with its ring). */
    private meldViews(melds: readonly Meld[], red: readonly CCard[]): MeldView[] {
        const views: MeldView[] = [];
        if (red.length) views.push({ id: 'red3', cards: [...red], label: `+${red.length * 100}` });
        for (const m of melds) views.push({ id: `m:${m.rank}`, cards: m.cards, closed: isCanasta(m) ? (isNatural(m) ? 'natural' : 'mixed') : null, label: isCanasta(m) ? (isNatural(m) ? '500' : '300') : `${sumValue(m.cards)}` });
        return views;
    }

    private refresh(): void {
        const snapshot = this.logic?.snapshot;
        if (!snapshot) return;
        const ctx = snapshot.context;
        const table = ctx.table;
        const p = this.parts;
        const t = this.config.texts;
        const phase: CanastaPhase | null = snapshot.hasTag('gameOver') ? 'gameOver' : snapshot.hasTag('handOver') ? 'handOver' : snapshot.hasTag('playing') ? 'playing' : null;
        if (phase) this.notify('phase', phase);
        const mine = snapshot.matches('playerTurn');
        const drawing = mine && table.step === 'draw';
        const playing = mine && table.step === 'play';

        const header = t.header.replace('{hand}', String(ctx.handNumber)).replace('{you}', String(ctx.totals.you)).replace('{georgi}', String(ctx.totals.georgi)).replace('{target}', String(ctx.rules.target));
        const you = this.spectating ? t.seatLabel.replace('{name}', this.config.names.you).replace('{cards}', String(table.hands.you.length)) : this.config.names.you;
        this.once('you', you, () => p.you.commands.emit('setName', you));
        p.you.commands.emit('setActive', phase === 'playing' && table.turn === 'you');
        const label = t.seatLabel.replace('{name}', this.config.names.georgi).replace('{cards}', String(table.hands.georgi.length));
        this.once('georgiLabel', label, () => p.georgi.commands.emit('setName', label));
        this.once('georgiTurn', String(phase === 'playing' && table.turn === 'georgi'), () => p.georgi.commands.emit('setActive', phase === 'playing' && table.turn === 'georgi'));
        const meldKey = (seat: Seat) => `${ctx.handNumber}:${table.redThrees[seat].length}:${table.melds[seat].map((m) => `${m.rank}${m.cards.length}`).join()}`;
        this.once('georgiMelds', meldKey('georgi'), () => p.georgiMelds.commands.emit('setMelds', this.meldViews(table.melds.georgi, table.redThrees.georgi)));
        this.once('myMelds', meldKey('you'), () => p.myMelds.commands.emit('setMelds', this.meldViews(table.melds.you, table.redThrees.you)));
        this.once('stock', `${ctx.handNumber}:${table.stock.length}`, () => p.stock.commands.emit('setCards', table.stock.map((c) => ({ rank: c.rank, suit: c.suit }))));
        this.once('pile', `${ctx.handNumber}:${table.pile.map((c) => c.id).join()}`, () => p.pile.commands.emit('setCards', table.pile.slice(-5).map((c) => ({ rank: c.rank, suit: c.suit }))));
        const handKey = `${ctx.handNumber}:${table.hands.you.map((c) => c.id).sort().join()}`;
        this.once('hand', handKey, () => {
            this.handShown = sortHand(table.hands.you);
            this.chosen = [];
            p.hand.commands.emit('sync', {
                cards: this.handShown.map((c) => ({ rank: c.rank, suit: c.suit, hidden: (c as FaceDown).hidden })),
                from: p[this.source].getGlobalPosition(),
                to: this.melding ? p.myMelds.toGlobal({ x: p.myMelds.layoutWidth / 2, y: 20 }) : undefined,
            });
            this.melding = false;
        });
        this.once('handOn', String(playing), () => {
            p.hand.commands.emit('setDisabled', !playing);
            if (!playing) p.hand.commands.emit('clearSelection');
        });

        // what the chosen cards can do
        const min = minimumFor(ctx, 'you');
        const meldable = playing && canMeld(ctx, this.chosen);
        const throwable = playing && this.chosen.length === 1 && canThrow(ctx, this.chosen[0]);
        const targets = playing ? table.melds.you.filter((m) => canAdd(ctx, m.rank, this.chosen)).map((m) => `m:${m.rank}`) : [];
        this.once('targets', targets.join(), () => p.myMelds.commands.emit('setHighlight', targets));

        let hint = '';
        if (drawing) hint = table.opened.you ? t.hints.drawOpened : t.hints.draw.replace('{min}', String(min));
        else if (playing) hint = this.chosen.length ? t.hints.choose.replace('{n}', String(this.chosen.length)) : table.opened.you ? t.hints.play : t.hints.playFirst.replace('{min}', String(min));
        else if (phase === 'playing') hint = t.hints.botTurn.replace('{name}', this.config.names.georgi);
        else if (phase === 'handOver') hint = t.hints.handOver;
        else if (phase === 'gameOver') hint = t.hints.gameOver;
        if (this.note && phase === 'playing') hint = this.note;
        const told = message(header, hint);
        this.once('message', told, () => p.message.commands.emit('setText', told));

        const actions = playing ? ['MELD', 'DISCARD'] : phase === 'handOver' ? ['NEXT_HAND'] : phase === 'gameOver' ? ['NEW_GAME'] : [];
        this.once('actions', actions.join(), () => p.actions.commands.emit('showOnly', actions));
        this.once('meldOk', String(meldable), () => p.actions.commands.emit('setEnabled', { id: 'MELD', enabled: meldable }));
        this.once('throwOk', String(throwable), () => p.actions.commands.emit('setEnabled', { id: 'DISCARD', enabled: throwable }));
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
        center(p.message, cx, L.message);
        place(p.georgi, L.georgi.x, L.georgi.y);
        place(p.georgiMelds, L.georgiMelds.x, L.georgiMelds.y);
        place(p.stock, L.stock.x, L.stock.y);
        place(p.pile, L.pile.x, L.pile.y);
        place(p.myMelds, L.myMelds.x, L.myMelds.y);
        place(p.banner, cx, L.stock.y + 40);
        p.hand.commands.emit('setMaxWidth', handWidth(size, scale));
        center(p.hand, cx, L.hand);
        if (this.spectating) place(p.you, cx, L.hand + 52);
        else place(p.you, L.you.x, L.you.y);
        center(p.actions, L.actions.x, L.actions.y);
    }
}
