import type { CardData, Modal, Settings } from '../../components';
import { cardCode } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { showTaken } from '../base/emptySeats';
import { WIDE_FRAME, fitFrame, handWidth, isWide } from '../base/FrameLayout';
import { DEFAULT_MACAO_CONFIG, type MacaoConfig } from './config';
import { MacaoFactory, type MacaoComponents } from './MacaoFactory';
import type { MacaoLogic } from './MacaoLogic';
import { SEATS, playable, sortHand, type Choice, type Rank, type Seat, type Suit } from './rules';
import type { MacaoEmitted, MacaoPhase } from './types';

export interface MacaoCommands {
    restart: void;
}

export interface MacaoOutput {
    phase: MacaoPhase;
    dealt: void;
    played: Seat;
    drew: Seat;
    won: { win: boolean };
}

type Emitted<T extends MacaoEmitted['type']> = Extract<MacaoEmitted, { type: T }>;

interface Spot {
    x: number;
    y: number;
}

/** Positions on the 400 × 760 phone frame (portraits, piles: their centre; the rest: centre top). */
const TALL = {
    frame: { width: 400, height: 760 },
    menu: { x: 10, y: 8 },
    header: 22,
    portraits: { north: { x: 200, y: 92 }, west: { x: 51, y: 296 }, east: { x: 349, y: 296 }, south: { x: 200, y: 470 } } as Record<Seat, Spot>,
    stock: { x: 146, y: 286 } as Spot,
    pile: { x: 254, y: 286 } as Spot,
    hint: 404,
    hand: 532,
    actions: 690,
};
const WIDE = {
    frame: WIDE_FRAME,
    menu: { x: 18, y: 14 },
    header: 24,
    portraits: { north: { x: 600, y: 96 }, west: { x: 380, y: 300 }, east: { x: 820, y: 300 }, south: { x: 326, y: 520 } } as Record<Seat, Spot>,
    stock: { x: 540, y: 290 } as Spot,
    pile: { x: 660, y: 290 } as Spot,
    hint: 404,
    hand: 454,
    actions: 600,
};

/**
 * „Макао“ for four: you against Георги, Иван and Мария. Play a card of the top card's suit or rank (two taps), or
 * draw; the specials attack (2, 3, K♥, K♠), make the next stand (4), ask for a rank (J – a chooser) or a suit
 * (A – a chooser). The first without cards wins the round.
 * The factory builds the components and the logic; this class connects them.
 */
export class MacaoGame extends Game<MacaoConfig, MacaoCommands, MacaoOutput> {
    private readonly factory: MacaoFactory;
    private parts!: MacaoComponents;
    private logic!: MacaoLogic;
    private size: SceneSize = { width: 400, height: 760 };
    private dialog: Modal | null = null;
    private rulesNext = false;
    /** A card lifted by the first tap (the second plays it). */
    private armed: string | null = null;
    /** An ace or a jack waiting for its choice. */
    private choosing: CardData | null = null;
    private readonly shown = new Map<string, string>();

    constructor(settings: Settings<MacaoConfig> | undefined, host: GameHost) {
        super('Macao', DEFAULT_MACAO_CONFIG, settings, host);
        this.factory = new MacaoFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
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
        this.listen(this.logic.state$, () => this.refresh());
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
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
        this.armed = this.choosing = null;
        this.logic.start({ rules: this.config.rules });
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.menu, p.header, p.portraits.north, p.portraits.west, p.portraits.east, p.stock, p.pile, p.hint, p.portraits.south, p.hand, p.actions, p.suits, p.ranks, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.hand.output.on('tap'), (card) => this.onTap(card));
        this.listen(p.stock.output.on('tap'), () => this.draw());
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'NEW_GAME') this.restart();
            if (id === 'DRAW') this.draw();
            if (id === 'PASS') this.logic.send({ type: 'PASS' });
            if (id === 'NEXT_ROUND') this.logic.send({ type: 'NEXT_ROUND' });
        });
        this.listen(p.suits.output.on('action'), (id) => this.chosen({ suit: id as Suit }));
        this.listen(p.ranks.output.on('action'), (id) => this.chosen({ rank: id === 'NONE' ? null : (id as Rank) }));
    }

    private draw(): void {
        if (!this.logic.snapshot?.matches('playerTurn') || this.choosing) return;
        this.logic.send({ type: 'DRAW' });
    }

    /** The first tap lifts a card, the second plays it – an ace or a jack asks first. */
    private onTap(card: CardData): void {
        if (!this.logic.snapshot?.matches('playerTurn') || this.choosing) return;
        const code = cardCode(card);
        if (this.armed !== code) {
            this.armed = code;
            return;
        }
        this.armed = null;
        if (card.rank === 'A' || card.rank === 'J') {
            this.choosing = card;
            this.refresh();
            return;
        }
        this.logic.send({ type: 'PLAY', card });
    }

    private chosen(choice: Choice): void {
        const card = this.choosing;
        if (!card) return;
        this.choosing = null;
        this.logic.send({ type: 'PLAY', card, choice });
        this.refresh();
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        const on = <T extends MacaoEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        const t = this.config.texts;
        on('dealt', () => {
            this.parts.hand.commands.emit('setCards', []);
            this.armed = null;
            this.choosing = null;
            this.parts.banner.commands.emit('hide');
            this.notify('dealt');
        });
        on('played', (e) => {
            const p = this.parts;
            p.pile.commands.emit('arriveFrom', e.seat === 'south' && !this.spectating ? p.hand.cardPoint(e.card) : p.portraits[e.seat].getGlobalPosition());
            if (e.left === 1) this.parts.portraits[e.seat].commands.emit('say', { text: t.says.macao });
            this.notify('played', e.seat);
        });
        on('drew', (e) => {
            const p = this.parts;
            if (e.seat !== 'south' && !e.stood) p.hand.commands.emit('transfer', { from: p.stock.getGlobalPosition(), to: p.portraits[e.seat].getGlobalPosition(), count: e.count });
            if (e.seat !== 'south' && (e.stood || e.count > 1)) this.parts.portraits[e.seat].commands.emit('say', { text: e.stood ? t.says.stands : t.says.draws.replace('{n}', String(e.count)) });
            this.notify('drew', e.seat);
        });
        on('won', (e) => {
            const win = e.seat === 'south';
            const list = SEATS.filter((_, i) => !this.logic.snapshot?.context.table.empty[i]).map((s) => `${this.config.names[s]} ${e.wins[s]}`).join(' · ');
            this.parts.banner.commands.emit('show', { title: win ? t.result.won : t.result.lost.replace('{name}', this.config.names[e.seat]), subtitle: t.result.wins.replace('{list}', list), tone: win ? 'success' : 'warning' });
            this.notify('won', { win });
        });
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
        const { table, round, wins } = snapshot.context;
        const p = this.parts;
        const t = this.config.texts;
        const phase: MacaoPhase | null = snapshot.hasTag('roundOver') ? 'roundOver' : snapshot.hasTag('playing') ? 'playing' : null;
        if (phase) this.notify('phase', phase);
        const mine = snapshot.matches('playerTurn');

        const header = t.header.replace('{round}', String(round)).replace('{wins}', String(wins.south));
        this.once('header', header, () => p.header.commands.emit('setText', header));
        this.once('empty', table.empty.join(), () => showTaken(table.empty, SEATS.map((seat) => p.portraits[seat])));
        for (const seat of SEATS) {
            const label = seat === 'south' && !this.spectating ? this.config.names.south : t.seatLabel.replace('{name}', this.config.names[seat]).replace('{cards}', String(table.hands[seat].length));
            if (this.spectating) p.portraits[seat].commands.emit('setBacks', table.hands[seat].length);
            this.once(`name:${seat}`, label, () => p.portraits[seat].commands.emit('setName', label));
            const active = phase === 'playing' && table.turn === seat;
            this.once(`turn:${seat}`, String(active), () => p.portraits[seat].commands.emit('setActive', active));
        }
        const handKey = `${round}:${table.hands.south.map(cardCode).sort().join()}`;
        this.once('hand', handKey, () => p.hand.commands.emit('sync', { cards: sortHand(table.hands.south), from: p.stock.getGlobalPosition() }));
        this.once('stock', `${round}:${table.stock.length}`, () => p.stock.commands.emit('setCards', table.stock));
        this.once('pile', `${round}:${table.pile.map(cardCode).join()}`, () => p.pile.commands.emit('setCards', table.pile.slice(-6)));
        const legal = mine && !this.choosing ? playable(table, 'south').map(cardCode) : null;
        this.once('legal', legal ? legal.join() : 'none', () => {
            p.hand.commands.emit('setDisabled', !legal);
            p.hand.commands.emit('setPlayable', legal ?? []);
            if (!legal) p.hand.commands.emit('clearSelection');
        });
        if (!mine) this.armed = null;

        // what is asked now
        let hint = '';
        if (this.choosing) hint = this.choosing.rank === 'A' ? t.hints.chooseSuit : t.hints.chooseRank;
        else if (mine && table.drawn) hint = t.hints.drawn;
        else if (mine && table.attack) hint = t.hints.attack.replace('{n}', String(table.attack));
        else if (mine && table.skip) hint = t.hints.skip;
        else if (table.demand && phase === 'playing') hint = t.hints.demand.replaceAll('{rank}', table.demand.rank);
        else if (table.suit && phase === 'playing') hint = t.hints.suit.replaceAll('{suit}', t.suits[table.suit]);
        else if (mine) hint = t.hints.play;
        else if (phase === 'playing') hint = t.hints.botTurn.replace('{name}', this.config.names[table.turn]);
        else hint = t.hints.roundOver;
        this.once('hint', hint, () => p.hint.commands.emit('setText', hint));

        const actions = this.choosing ? [] : mine ? (table.drawn ? ['PASS'] : ['DRAW']) : phase === 'roundOver' ? ['NEXT_ROUND', 'NEW_GAME'] : [];
        this.once('actions', actions.join(), () => p.actions.commands.emit('showOnly', actions));
        const drawLabel = table.attack ? t.actions.drawN.replace('{n}', String(table.attack)) : table.skip ? t.actions.stand : t.actions.draw;
        this.once('drawLabel', drawLabel, () => p.actions.commands.emit('setLabel', { id: 'DRAW', label: drawLabel }));
        const suits = this.choosing?.rank === 'A' ? ['S', 'H', 'D', 'C'] : [];
        const ranks = this.choosing?.rank === 'J' ? ['5', '6', '7', '8', '9', '10', 'NONE'] : [];
        this.once('suits', suits.join(), () => p.suits.commands.emit('showOnly', suits));
        this.once('ranks', ranks.join(), () => p.ranks.commands.emit('showOnly', ranks));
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
        for (const seat of SEATS) {
            const { x, y } = L.portraits[seat];
            const offset = this.spectating && L === TALL ? (seat === 'south' ? 100 : seat === 'north' ? 18 : 0) : 0;
            place(p.portraits[seat], x, y + offset);
        }
        place(p.stock, L.stock.x, L.stock.y);
        place(p.pile, L.pile.x, L.pile.y);
        place(p.banner, cx, L.stock.y);
        center(p.hint, cx, L.hint);
        p.hand.commands.emit('setMaxWidth', handWidth(size, scale));
        center(p.hand, cx, L.hand);
        center(p.actions, cx, L.actions);
        center(p.suits, cx, L.actions);
        center(p.ranks, cx, L.actions);
    }
}
