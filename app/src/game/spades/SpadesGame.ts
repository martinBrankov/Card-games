import type { CardData, Modal, Settings } from '../../components';
import { cardCode } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, handWidth, isWide } from '../base/FrameLayout';
import { DEFAULT_SPADES_CONFIG, type SpadesConfig } from './config';
import { SpadesFactory, type SpadesComponents } from './SpadesFactory';
import type { SpadesLogic } from './SpadesLogic';
import { estimateBid } from './bot';
import { legalFor } from './moves';
import { SEATS, TEAMS, teamOf, trickWinner, type Seat } from './rules';
import type { SpadesEmitted, SpadesPhase } from './types';

export interface SpadesCommands {
    restart: void;
}

export interface SpadesOutput {
    phase: SpadesPhase;
    dealt: void;
    bid: Seat;
    cardPlayed: Seat;
    /** A trick went to your team or theirs. */
    trickTaken: { ours: boolean };
    handEnd: { points: number };
    gameOver: { win: boolean };
}

type Emitted<T extends SpadesEmitted['type']> = Extract<SpadesEmitted, { type: T }>;
type Snapshot = NonNullable<SpadesLogic['snapshot']>;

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
    header: 22,
    portraits: { north: { x: 200, y: 92 }, west: { x: 51, y: 296 }, east: { x: 349, y: 296 }, south: { x: 200, y: 470 } } as Record<Seat, Spot>,
    trick: { x: 200, y: 290 },
    hint: 412,
    hand: 532,
    actions: 690,
};
/** Desktop: the same table, wider; the hand and the buttons under it. */
const WIDE = {
    frame: WIDE_FRAME,
    menu: { x: 18, y: 14 },
    header: 24,
    portraits: { north: { x: 600, y: 96 }, west: { x: 380, y: 300 }, east: { x: 820, y: 300 }, south: { x: 326, y: 520 } } as Record<Seat, Spot>,
    trick: { x: 600, y: 300 },
    hint: 432,
    hand: 454,
    actions: 600,
};

/**
 * „Пика“ (Spades) for four in two teams: you and Иван against Георги and Мария. Everybody bids its tricks (0 =
 * nil), then 13 tricks with spades as trumps; a team scores its bid if it makes it, loses it if not; 300 wins.
 * The factory builds the components and the logic; this class connects them:
 * - the bid buttons (− / Обяви N / +), your hand (two taps to play a card), the menu → logic events
 * - logic announcements (dealt, bid, played, trick taken, hand scored…) → the hand, the trick, the portraits, the banner
 * - the logic's state → which cards may be tapped, whose turn it is, the texts
 */
export class SpadesGame extends Game<SpadesConfig, SpadesCommands, SpadesOutput> {
    private readonly factory: SpadesFactory;
    private parts!: SpadesComponents;
    private logic!: SpadesLogic;
    private size: SceneSize = { width: 400, height: 760 };
    private dialog: Modal | null = null;
    private rulesNext = false;
    /** The bid the buttons show (the player's choice before „Обяви“). */
    private bidValue = 3;
    /** A card lifted by the first tap (the second plays it). */
    private armed: string | null = null;
    private note = '';
    private noteUntil = 0;
    private noteTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly shown = new Map<string, string>();

    constructor(settings: Settings<SpadesConfig> | undefined, host: GameHost) {
        super('Hearts', DEFAULT_SPADES_CONFIG, settings, host);
        this.factory = new SpadesFactory(host, this.config);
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
        return [p.backdrop, p.menu, p.header, p.portraits.north, p.portraits.west, p.portraits.east, p.trick, p.hint, p.hand, p.portraits.south, p.actions, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindInput(): void {
        const p = this.parts;
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.hand.output.on('tap'), (card) => this.onTap(card));
        this.listen(p.hand.output.on('play'), ({ card, from, rotation }) => p.trick.commands.emit('place', { slot: 'south', card, from, rotation }));
        this.listen(p.actions.output.on('action'), (id) => {
            if (id === 'MINUS' || id === 'PLUS') {
                this.bidValue = Math.max(0, Math.min(13, this.bidValue + (id === 'PLUS' ? 1 : -1)));
                this.refresh();
            }
            if (id === 'BID') this.logic.send({ type: 'BID', tricks: this.bidValue });
            if (id === 'NEXT_HAND' || id === 'NEW_GAME') this.logic.send({ type: id });
        });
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
        const on = <T extends SpadesEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('dealt', (e) => this.onDealt(e));
        on('bid', (e) => this.onBid(e));
        on('played', (e) => this.onPlayed(e));
        on('trickTaken', (e) => this.onTrickTaken(e));
        on('handScored', (e) => this.onHandScored(e));
        on('gameOver', (e) => this.onGameOver(e));
        on('newGame', () => this.clearTable());
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ hands, trick }: Snapshot['context']): void {
        this.clearTable();
        this.parts.hand.commands.emit('setSelectMode', 'single');
        this.parts.hand.commands.emit('setCards', hands.south);
        for (const { seat, card } of trick) this.parts.trick.commands.emit('place', { slot: seat, card });
        this.bidValue = this.onlineTable ? 3 : estimateBid(hands.south); // no advice against people
    }

    private clearTable(): void {
        this.armed = null;
        this.parts.hand.commands.emit('setCards', []);
        this.parts.trick.commands.emit('clear');
        this.parts.banner.commands.emit('hide');
    }

    private onDealt({ hands }: Emitted<'dealt'>): void {
        this.clearTable();
        const hand = this.parts.hand.commands;
        hand.emit('setSelectMode', 'single');
        const { trick, portraits } = this.parts;
        hand.emit('sync', { cards: hands.south, from: trick.getGlobalPosition() });
        for (const seat of SEATS) {
            if (seat === 'south') continue;
            const to = portraits[seat].getGlobalPosition();
            hands[seat].forEach((_, i) => trick.commands.emit('dealTo', { to, delay: i * 22 }));
        }
        this.bidValue = this.onlineTable ? 3 : estimateBid(hands.south); // no advice against people
        this.notify('dealt');
    }

    private onBid({ seat, tricks }: Emitted<'bid'>): void {
        const says = this.config.texts.says;
        this.parts.portraits[seat].commands.emit('say', { text: tricks === 0 ? says.nil : says.bid.replace('{n}', String(tricks)) });
        this.notify('bid', seat);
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

    private onTrickTaken({ winner }: Emitted<'trickTaken'>): void {
        const p = this.parts;
        p.trick.commands.emit('collect', { to: p.portraits[winner].getGlobalPosition() });
        this.notify('trickTaken', { ours: teamOf(winner) === 'us' });
    }

    /** The banner: each team's bid, tricks and points (nil made / lost, the bag penalty). */
    private onHandScored({ scores }: Emitted<'handScored'>): void {
        const t = this.config.texts;
        const line = (team: 'us' | 'them') => {
            const s = scores[team];
            const extra = [...s.nils.map((n) => `${this.config.names[n.seat]}: ${n.made ? t.result.nilMade : t.result.nilLost}`), ...(s.bagPenalty ? [t.result.bags] : [])];
            const points = s.points > 0 ? `+${s.points}` : String(s.points);
            return t.result.team.replace('{team}', this.config.teams[team]).replace('{bid}', String(s.bid)).replace('{tricks}', String(s.tricks)).replace('{points}', points) + (extra.length ? ` (${extra.join(', ')})` : '');
        };
        this.parts.banner.commands.emit('show', { title: line('us'), subtitle: line('them'), tone: scores.us.points >= scores.them.points ? 'success' : 'warning' });
        this.notify('handEnd', { points: scores.us.points });
    }

    private onGameOver({ winner, totals }: Emitted<'gameOver'>): void {
        const t = this.config.texts;
        const win = winner === 'us';
        const list = TEAMS.map((team) => `${this.config.teams[team]} ${totals[team]}`).join(' · ');
        this.parts.banner.commands.emit('show', { title: win ? t.result.won : t.result.lost, subtitle: list, tone: win ? 'success' : 'warning' });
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

    private phase(snapshot: Snapshot): SpadesPhase | null {
        for (const tag of ['bidding', 'playing', 'handOver', 'gameOver'] as const) if (snapshot.hasTag(tag)) return tag;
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
        const turn = (phase === 'playing' && ctx.trick.length < 4) || phase === 'bidding' ? ctx.turn : null;

        const header = t.header.replace('{hand}', String(ctx.handNumber)).replace('{us}', String(ctx.totals.us)).replace('{them}', String(ctx.totals.them));
        this.once('header', header, () => p.header.commands.emit('setText', header));
        for (const seat of SEATS) {
            const bid = ctx.bids[seat];
            const label = bid === null ? this.config.names[seat] : t.seatPlaying.replace('{name}', this.config.names[seat]).replace('{tricks}', String(ctx.tricks[seat])).replace('{bid}', bid === 0 ? t.nil : String(bid));
            if (this.spectating) p.portraits[seat].commands.emit('setBacks', ctx.hands[seat].length);
            this.once(`name:${seat}`, label, () => p.portraits[seat].commands.emit('setName', label));
            this.once(`turn:${seat}`, String(seat === turn), () => p.portraits[seat].commands.emit('setActive', seat === turn));
        }

        // the hand: in a trick only the legal cards (while bidding the hand is to look at)
        const legal = myTurn ? legalFor(ctx, 'south').map(cardCode) : null;
        this.once('hand', legal ? `play:${legal.join()}` : 'wait', () => {
            const hand = p.hand.commands;
            hand.emit('setDisabled', !myTurn);
            hand.emit('setPlayable', legal);
        });
        if (!myTurn) this.armed = null;

        const myBid = snapshot.matches({ bidding: 'playerBid' });
        const biddingTurn = phase === 'bidding' ? ctx.turn : null;
        let hint = '';
        if (myBid) hint = this.onlineTable ? t.hints.bidOnline : t.hints.bid.replace('{n}', String(estimateBid(ctx.hands.south)));
        else if (biddingTurn) hint = t.hints.botBid.replace('{name}', this.config.names[biddingTurn]);
        else if (myTurn) hint = !ctx.trick.length ? t.hints.lead : t.hints.follow;
        else if (turn) hint = t.hints.botTurn.replace('{name}', this.config.names[turn]);
        else if (phase === 'handOver') hint = t.hints.handOver;
        else if (phase === 'gameOver') hint = t.hints.gameOver;
        if (this.note && Date.now() < this.noteUntil) hint = this.note;
        this.once('hint', hint, () => p.hint.commands.emit('setText', hint));

        const actions: string[] = myBid ? ['MINUS', 'BID', 'PLUS'] : phase === 'handOver' ? ['NEXT_HAND'] : phase === 'gameOver' ? ['NEW_GAME'] : [];
        this.once('actions', actions.join(), () => p.actions.commands.emit('showOnly', actions));
        const bidLabel = this.bidValue === 0 ? t.actions.nilBid : t.actions.bid.replace('{n}', String(this.bidValue));
        this.once('bidLabel', bidLabel, () => p.actions.commands.emit('setLabel', { id: 'BID', label: bidLabel }));
        this.once('minus', String(this.bidValue > 0), () => p.actions.commands.emit('setEnabled', { id: 'MINUS', enabled: this.bidValue > 0 }));
        this.once('plus', String(this.bidValue < 13), () => p.actions.commands.emit('setEnabled', { id: 'PLUS', enabled: this.bidValue < 13 }));
        this.once('nextReady', String(phase === 'handOver' && ctx.winner === null), () => p.actions.commands.emit('setEnabled', { id: 'NEXT_HAND', enabled: phase === 'handOver' && ctx.winner === null }));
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
        place(p.trick, L.trick.x, L.trick.y);
        place(p.banner, L.trick.x, L.trick.y);
        center(p.hint, cx, L.hint);
        p.hand.commands.emit('setMaxWidth', handWidth(size, scale));
        center(p.hand, cx, L.hand);
        center(p.actions, cx, L.actions);
    }
}
