import type { FaceDown } from '../online/hiding';
import type { CardData, Modal, Settings } from '../../components';
import { cardCode } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, handWidth, isWide } from '../base/FrameLayout';
import { DEFAULT_HEARTS_CONFIG, type HeartsConfig } from './config';
import { HeartsFactory, type HeartsComponents } from './HeartsFactory';
import type { HeartsLogic } from './HeartsLogic';
import { legalFor } from './moves';
import { SEATS, TWO_OF_CLUBS, passTarget, same, trickWinner, type Seat } from './rules';
import type { HeartsEmitted, HeartsPhase } from './types';

export interface HeartsCommands {
    restart: void;
}

export interface HeartsOutput {
    phase: HeartsPhase;
    dealt: void;
    passed: void;
    cardPlayed: Seat;
    /** A trick with points went to someone ({ you: it was you }). */
    trickTaken: { you: boolean; points: number };
    handEnd: { points: number };
    gameOver: { win: boolean };
}

type Emitted<T extends HeartsEmitted['type']> = Extract<HeartsEmitted, { type: T }>;
type Snapshot = NonNullable<HeartsLogic['snapshot']>;

const SUIT_MARK: Record<string, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
const cardName = (c: CardData) => `${c.rank}${SUIT_MARK[c.suit]}`;
/** A received-cards line stays this long, ms. */
const NOTE_MS = 3500;

interface Spot {
    x: number;
    y: number;
}

/** Positions on the 400 × 760 phone frame (portraits: their centre; the rest: centre top). */
const TALL = {
    frame: { width: 400, height: 760 },
    menu: { x: 10, y: 8 },
    message: 22,
    portraits: { north: { x: 200, y: 92 }, west: { x: 51, y: 296 }, east: { x: 349, y: 296 }, south: { x: 200, y: 470 } } as Record<Seat, Spot>,
    trick: { x: 200, y: 290 },
    hand: 532,
    actions: 690,
};
/** Desktop: the same table, wider; the hand and the buttons under it. */
const WIDE = {
    frame: WIDE_FRAME,
    menu: { x: 18, y: 14 },
    message: 24,
    portraits: { north: { x: 600, y: 96 }, west: { x: 380, y: 300 }, east: { x: 820, y: 300 }, south: { x: 326, y: 520 } } as Record<Seat, Spot>,
    trick: { x: 600, y: 300 },
    hand: 454,
    actions: 600,
};

/**
 * „Сърца“ (Hearts) for four: you against Георги, Мария and Иван. Pass three cards, then play 13 tricks: follow
 * suit, hearts and the queen of spades are points, the fewest points win the game at 100.
 * The factory builds the components and the logic; this class connects them:
 * - your hand (three to pass; two taps to play a card), the buttons, the menu → logic events
 * - logic announcements (dealt, passed, played, trick taken, hand scored…) → the hand, the trick, the portraits, the banner
 * - the logic's state → which cards may be tapped, whose turn it is, the texts
 */
export class HeartsGame extends Game<HeartsConfig, HeartsCommands, HeartsOutput> {
    private readonly factory: HeartsFactory;
    private parts!: HeartsComponents;
    private logic!: HeartsLogic;
    private size: SceneSize = { width: 400, height: 760 };
    private dialog: Modal | null = null;
    private rulesNext = false;
    /** The cards chosen to pass. */
    private chosen: CardData[] = [];
    /** A card lifted by the first tap (the second plays it). */
    private armed: string | null = null;
    private note = '';
    private noteUntil = 0;
    private noteTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly shown = new Map<string, string>();

    constructor(settings: Settings<HeartsConfig> | undefined, host: GameHost) {
        super('Hearts', DEFAULT_HEARTS_CONFIG, settings, host);
        this.factory = new HeartsFactory(host, this.config);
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
        this.clearTable();
        this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.menu, p.message, p.portraits.north, p.portraits.west, p.portraits.east, p.trick, p.hand, p.portraits.south, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.hand.output.on('select'), (cards) => this.onSelect(cards));
        this.listen(p.hand.output.on('tap'), (card) => this.onTap(card));
        this.listen(p.hand.output.on('play'), ({ card, from, rotation }) => p.trick.commands.emit('place', { slot: 'south', card, from, rotation }));
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'PASS') this.logic.send({ type: 'PASS', cards: this.chosen });
            if (id === 'NEXT_HAND' || id === 'NEW_GAME') this.logic.send({ type: id });
        });
    }

    /** Passing: up to three cards; at three only those can be tapped (to take one back). */
    private onSelect(cards: CardData[]): void {
        if (!this.logic.snapshot?.hasTag('passing')) return;
        this.chosen = cards.slice(0, 3);
        this.parts.hand.commands.emit('setPlayable', this.chosen.length >= 3 ? this.chosen.map(cardCode) : null);
        this.refresh();
    }

    /** Playing: the first tap lifts a card, the second plays it. */
    private onTap(card: CardData): void {
        if (!this.logic.snapshot?.matches({ playing: 'playerTurn' })) return;
        const code = cardCode(card);
        if (this.armed !== code) {
            this.armed = code;
            return;
        }
        this.armed = null;
        this.logic.send({ type: 'PLAY', card });
    }

    // ---------------------------------------------------------------- logic → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const on = <T extends HeartsEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dealt', (e) => this.onDealt(e));
        on('passed', (e) => this.onPassed(e));
        on('played', (e) => this.onPlayed(e));
        on('trickTaken', (e) => this.onTrickTaken(e));
        on('handScored', (e) => this.onHandScored(e));
        on('gameOver', (e) => this.onGameOver(e));
        on('newGame', () => this.clearTable());
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ hands, trick }: Snapshot['context']): void {
        this.clearTable();
        this.parts.hand.commands.emit('setSelectMode', this.logic.snapshot?.hasTag('passing') ? 'multi' : 'single');
        this.parts.hand.commands.emit('setCards', hands.south);
        for (const { seat, card } of trick) this.parts.trick.commands.emit('place', { slot: seat, card });
    }

    private clearTable(): void {
        this.chosen = [];
        this.armed = null;
        this.parts.hand.commands.emit('setCards', []);
        this.parts.trick.commands.emit('clear');
        this.parts.banner.commands.emit('hide');
    }

    private onDealt({ hands, direction }: Emitted<'dealt'>): void {
        this.clearTable();
        if (direction === 'none') this.setNote(this.config.texts.hints.noPass.replace('{hand}', String(this.logic.snapshot?.context.handNumber ?? 1)));
        const hand = this.parts.hand.commands;
        hand.emit('setSelectMode', direction === 'none' ? 'single' : 'multi');
        const { trick, portraits } = this.parts;
        hand.emit('sync', { cards: hands.south, from: trick.getGlobalPosition() });
        for (const seat of SEATS) {
            if (seat === 'south') continue;
            const to = portraits[seat].getGlobalPosition();
            hands[seat].forEach((_, i) => trick.commands.emit('dealTo', { to, delay: i * 22 }));
        }
        this.notify('dealt');
    }

    private onPassed({ given, received, hands }: Emitted<'passed'>): void {
        this.chosen = [];
        const hand = this.parts.hand.commands;
        hand.emit('setSelectMode', 'single');
        hand.emit('setPlayable', null);
        const direction = this.logic.snapshot!.context.direction;
        const point = (seat: Seat) => this.parts.portraits[seat].getGlobalPosition();
        const donor = SEATS.find((s) => passTarget(s, direction) === 'south')!;
        hand.emit('sync', { cards: hands.south, from: point(donor), to: point(passTarget('south', direction)) });
        for (const seat of SEATS) {
            const target = passTarget(seat, direction);
            if (seat === 'south' || target === 'south') continue;
            hand.emit('transfer', { from: point(seat), to: point(target), count: given.length });
        }
        // somebody who watches does not know the cards
        if (!received.some((card: FaceDown) => card.hidden)) this.setNote(this.config.texts.hints.received.replace('{cards}', received.map(cardName).join(' ')));
        this.notify('passed');
    }

    private onPlayed({ seat, card, broke }: Emitted<'played'>): void {
        const p = this.parts;
        this.armed = null;
        if (seat === 'south' && !this.spectating) p.hand.commands.emit('play', cardCode(card));
        else p.trick.commands.emit('place', { slot: seat, card, from: p.portraits[seat].getGlobalPosition(), flip: true });
        if (broke) this.setNote(this.config.texts.hints.broken);
        const trick = this.logic.snapshot?.context.trick ?? [];
        if (trick.length === 4) p.trick.commands.emit('highlight', trickWinner(trick));
        this.notify('cardPlayed', seat);
    }

    private onTrickTaken({ winner, points }: Emitted<'trickTaken'>): void {
        const p = this.parts;
        p.trick.commands.emit('collect', { to: p.portraits[winner].getGlobalPosition() });
        if (points) p.portraits[winner].commands.emit('say', { text: this.config.texts.trickPoints.replace('{points}', String(points)) });
        this.notify('trickTaken', { you: winner === 'south', points });
    }

    private onHandScored({ points, moon, totals }: Emitted<'handScored'>): void {
        const t = this.config.texts;
        const title = moon ? t.result.moon.replace('{name}', this.config.names[moon]) : t.result.hand.replace('{points}', String(points.south)).replace('{total}', String(totals.south));
        const list = SEATS.map((s) => `${this.config.names[s]} ${totals[s]}`).join(' · ');
        this.parts.banner.commands.emit('show', { title, subtitle: t.result.totals.replace('{list}', list), tone: points.south === 0 ? 'success' : points.south >= 13 ? 'danger' : 'info' });
        this.notify('handEnd', { points: points.south });
    }

    private onGameOver({ winners, totals }: Emitted<'gameOver'>): void {
        const t = this.config.texts;
        const win = winners.includes('south');
        const list = SEATS.map((s) => `${this.config.names[s]} ${totals[s]}`).join(' · ');
        const title = win ? t.result.won : t.result.lost.replace('{names}', winners.map((s) => this.config.names[s]).join(' и '));
        this.parts.banner.commands.emit('show', { title, subtitle: list, tone: win ? 'success' : 'warning' });
        this.notify('gameOver', { win });
    }

    private setNote(text: string): void {
        this.note = text;
        this.noteUntil = Date.now() + NOTE_MS;
        if (this.noteTimer) clearTimeout(this.noteTimer);
        this.noteTimer = setTimeout(() => {
            this.noteTimer = null;
            this.note = '';
            this.refresh();
        }, NOTE_MS);
        this.refresh();
    }

    // ---------------------------------------------------------------- state → what is shown

    /** Calls `apply` only when `value` changed since the last time for `key`. */
    private once(key: string, value: string, apply: () => void): void {
        if (this.shown.get(key) === value) return;
        this.shown.set(key, value);
        apply();
    }

    private phase(snapshot: Snapshot): HeartsPhase | null {
        for (const tag of ['passing', 'playing', 'handOver', 'gameOver'] as const) if (snapshot.hasTag(tag)) return tag;
        return null;
    }

    private refresh(): void {
        const snapshot = this.logic?.snapshot;
        if (!snapshot) return;
        const ctx = snapshot.context;
        const p = this.parts;
        const t = this.config.texts;
        const phase = this.phase(snapshot);
        if (phase) this.notify('phase', phase);
        const myTurn = snapshot.matches({ playing: 'playerTurn' });
        const turn = phase === 'playing' && ctx.trick.length < 4 ? ctx.turn : null;

        for (const seat of SEATS) {
            const label = t.seatLabel.replace('{name}', this.config.names[seat]).replace('{points}', String(ctx.totals[seat] + ctx.taken[seat]));
            if (this.spectating) p.portraits[seat].commands.emit('setBacks', ctx.hands[seat].length);
            this.once(`name:${seat}`, label, () => p.portraits[seat].commands.emit('setName', label));
            this.once(`turn:${seat}`, String(seat === turn), () => p.portraits[seat].commands.emit('setActive', seat === turn));
        }

        // the hand: in a trick only the legal cards; while passing every card (three at most)
        const legal = myTurn ? legalFor(ctx, 'south').map(cardCode) : null;
        this.once('hand', phase === 'passing' ? `pass:${this.chosen.length >= 3}` : legal ? `play:${legal.join()}` : 'wait', () => {
            const hand = p.hand.commands;
            hand.emit('setDisabled', !(phase === 'passing' || myTurn));
            if (phase === 'passing') hand.emit('setPlayable', this.chosen.length >= 3 ? this.chosen.map(cardCode) : null);
            else hand.emit('setPlayable', legal);
        });
        if (!myTurn) this.armed = null;

        let hint = '';
        if (phase === 'passing') {
            hint = (this.chosen.length ? t.hints.passCount.replace('{n}', String(this.chosen.length)) : t.hints.pass.replace('{hand}', String(ctx.handNumber)))
                .replace('{direction}', t.directions[ctx.direction]);
        }
        else if (myTurn) hint = !ctx.trick.length ? (ctx.tricksPlayed === 0 && ctx.hands.south.some((c) => same(c, TWO_OF_CLUBS)) ? t.hints.leadTwo : t.hints.lead) : t.hints.follow;
        else if (turn) hint = t.hints.botTurn.replace('{name}', this.config.names[turn]);
        else if (phase === 'handOver') hint = t.hints.handOver;
        else if (phase === 'gameOver') hint = t.hints.gameOver;
        if (this.note && Date.now() < this.noteUntil) hint = this.note;
        this.once('hint', hint, () => p.message.commands.emit('setText', hint));

        const actions: string[] = phase === 'passing' ? ['PASS'] : phase === 'handOver' ? ['NEXT_HAND'] : phase === 'gameOver' ? ['NEW_GAME'] : [];
        this.once('actions', actions.join(), () => p.actions.commands.emit('showOnly', actions));
        this.once('passReady', String(this.chosen.length === 3), () => p.actions.commands.emit('setEnabled', { id: 'PASS', enabled: this.chosen.length === 3 }));
        this.once('nextReady', String(phase === 'handOver' && ctx.winners === null), () => p.actions.commands.emit('setEnabled', { id: 'NEXT_HAND', enabled: phase === 'handOver' && ctx.winners === null }));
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
        for (const seat of SEATS) {
            const { x, y } = L.portraits[seat];
            const offset = this.spectating && L === TALL ? (seat === 'south' ? 100 : seat === 'north' ? 18 : 0) : 0;
            place(p.portraits[seat], x, y + offset);
        }
        place(p.trick, L.trick.x, L.trick.y);
        place(p.banner, L.trick.x, L.trick.y);
        center(p.message, cx, L.message);
        p.hand.commands.emit('setMaxWidth', handWidth(size, scale));
        center(p.hand, cx, L.hand);
        center(p.actions, cx, L.actions);
    }
}
