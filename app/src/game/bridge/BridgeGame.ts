import { timer, type Subscription } from 'rxjs';
import { cardLayoutMotion, fadeShown, isShown, Modal, cardCode, type BannerMessage, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, handWidth, isWide } from '../base/FrameLayout';
import type { BridgeLogic } from './BridgeLogic';
import { BridgeFactory, type BridgeComponents } from './BridgeFactory';
import { DEFAULT_BRIDGE_CONFIG, type BridgeConfig } from './config';
import { playableCards } from './moves';
import {
    BRIDGE_RANKS,
    LEVELS,
    SEATS,
    STRAINS,
    bidCall,
    callerAfter,
    dummyOf,
    legalCalls,
    openingLeader,
    sideOf,
    winningPlay,
    type BoardScore,
    type Call,
    type Contract,
    type Seat,
    type Side,
    type Strain,
} from './rules';
import type { BridgeEmitted, BridgePhase } from './types';

export interface BridgeCommands {
    /** Start a new game (board 1). */
    restart: void;
}

export interface BridgeOutput {
    phase: BridgePhase;
    cardDealt: Seat;
    called: { seat: Seat; call: Call };
    cardPlayed: Seat;
    trickTaken: Side;
    /** `win` = North–South scored; a passed-out board (`score.contract` null) is neither won nor lost. */
    handEnd: { win: boolean; score: BoardScore };
}

type Snapshot = NonNullable<BridgeLogic['snapshot']>;
type Emitted<T extends BridgeEmitted['type']> = Extract<BridgeEmitted, { type: T }>;
type Vars = Record<string, string | number>;

const PHASES: BridgePhase[] = ['dealing', 'bidding', 'playing', 'handOver'];
const FLASH_MS = 1300;
/** Rows of the bidding history that fit (the older ones scroll off). */
const HISTORY_ROWS = 7;
/** Hand order: suits alternate colours, ranks in natural order. */
const SUIT_ORDER = ['S', 'H', 'C', 'D'];

interface Spot { x: number; y: number }

/** Where the parts sit on a design frame scaled to fit the scene (points of the frame). The table column is centered at `cx`. */
interface TableLayout {
    frame: { width: number; height: number };
    /** The table column (header … hand) is the 400-wide phone design; this moves and shrinks it. */
    cx: number;
    k: number;
    menu: Spot;
    /** Top-left of the history columns / center top of the result. */
    history: Spot;
    result: Spot;
}

const TALL: TableLayout = { frame: { width: 400, height: 750 }, cx: 200, k: 1, menu: { x: 10, y: 8 }, history: { x: 82, y: 274 }, result: { x: 200, y: 274 } };
/** Wide: the same column, smaller, left of centre; the history or the result sits beside the table. */
const WIDE: TableLayout = { frame: WIDE_FRAME, cx: 500, k: 0.84, menu: { x: 18, y: 14 }, history: { x: 748, y: 160 }, result: { x: 866, y: 160 } };

/** Positions inside the 400 × 750 phone column. */
const COL = {
    header: 44,
    portraits: { north: { x: 200, y: 114 }, west: { x: 42, y: 362 }, east: { x: 358, y: 362 }, south: { x: 26, y: 451 } } as Record<Seat, Spot>,
    top: 177,
    info: 266,
    trick: 382,
    tricks: 466,
    hintPlaying: 643,
    levels: 436,
    strains: 480,
    calls: 526,
    hintBidding: 576,
    hand: 602,
};
const HISTORY_COLUMN = { width: 56, gap: 4 };

/**
 * Bridge for four: you (south) and a bot partner (north) against two bots, in the GPT design.
 * The factory builds the components and the logic; this class connects them:
 * - player input (level / suit / call buttons, two taps on a card, the menu) → logic events
 * - logic announcements (dealt, called, played, trick taken…) → component commands
 * - the logic's state → what is shown (history, bars, hints, who may be tapped)
 */
export class BridgeGame extends Game<BridgeConfig, BridgeCommands, BridgeOutput> {
    private readonly factory: BridgeFactory;
    private parts!: BridgeComponents;
    private logic!: BridgeLogic;
    private armed: string | null = null;
    private bannerTimer: Subscription | null = null;
    private readonly tableMotion = cardLayoutMotion(this.host.look.tableLayout);
    private reflow() {
        if (this.tableMotion) this.tableMotion.morph(this.sceneOrder(), () => this.layout(this.size));
        else this.layout(this.size);
    }
    private size: SceneSize = { ...TALL.frame };
    private menu: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;
    /** Whose cards the top hand shows: the partner's (hidden) until the opening lead, then the dummy's. */
    private topSeat: Seat = 'north';
    private level: number | null = null;
    private strain: Strain | null = null;
    private phase: BridgePhase | null = null;
    /** Last text / flag sent to each part, so that the state watcher only talks when something changed. */
    private readonly shown = new Map<unknown, string>();

    constructor(settings: Settings<BridgeConfig> | undefined, host: GameHost) {
        super('Bridge', DEFAULT_BRIDGE_CONFIG, settings, host);
        this.factory = new BridgeFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) {
            this.parts.portraits.south.configure({ showLabel: true });
            this.parts.hand.renderable = false;
        }
        if (this.tableMotion) this.parts.banner.commands.emit('setWidth', 344);
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindPlayerInput();
        this.bindTableFlow();
        this.bindAnnouncements();
        this.listen(this.logic.state$, (snapshot) => this.refresh(snapshot));
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.bannerTimer?.unsubscribe();
        this.closeMenu();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.tableMotion?.dispose();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        this.clearTable();
        this.logic.send({ type: 'NEW_GAME' });
    }

    private sceneOrder() {
        const p = this.parts;
        const history = SEATS.map((seat) => p.history[seat]);
        return [p.backdrop, p.header, p.menu, ...history, p.result, p.portraits.north, p.portraits.west, p.portraits.east, p.top, p.info, p.trick, p.tricks, p.hint, p.portraits.south, p.levels, p.strains, p.calls, p.hand, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const p = this.parts;
        for (const bar of [p.levels, p.strains, p.calls]) this.listen(bar.output.on('action'), (id) => this.onAction(id));
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.hand.output.on('tap'), (card) => this.onCardTap('south', card));
        this.listen(p.top.output.on('tap'), (card) => this.onCardTap(this.topSeat, card));
    }

    private onAction(id: string): void {
        if (id === 'RESTART' && this.phase === 'handOver') return this.restart();
        if (id === 'NEXT_HAND') return this.logic.send({ type: 'NEXT_HAND' });
        if (id === 'PASS') return this.send({ type: 'pass' });
        if (id === 'DOUBLE') return this.send({ type: 'double' });
        if (id === 'REDOUBLE') return this.send({ type: 'redouble' });
        if (id === 'BID') {
            if (this.level !== null && this.strain !== null) this.send(bidCall(this.level, this.strain));
            return;
        }
        if (id.startsWith('L')) this.level = Number(id.slice(1));
        else this.pickStrain(id as Strain);
        this.refresh(this.logic.snapshot);
    }

    /** A suit that is too low for the chosen level moves the choice to its lowest allowed level. */
    private pickStrain(strain: Strain): void {
        this.strain = strain;
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const allowed = legalCalls(ctx.dealer, ctx.calls, 'south').some((c) => c.type === 'bid' && c.level === this.level && c.strain === strain);
        if (!allowed) this.level = null;
    }

    private send(call: Call): void {
        this.level = null;
        this.strain = null;
        this.logic.send({ type: 'BID', call });
    }

    /** First tap lifts a card, the second plays it. */
    private onCardTap(seat: Seat, card: CardData): void {
        const s = this.logic.snapshot;
        if (!s?.matches({ hand: { playing: 'playerMove' } }) || s.context.turn !== seat) return;
        const key = `${seat}:${cardCode(card)}`;
        if (this.armed !== key) {
            this.armed = key;
            return;
        }
        this.armed = null;
        this.logic.send({ type: 'PLAY', seat, card });
    }

    // ---------------------------------------------------------------- component → component

    private bindTableFlow(): void {
        const p = this.parts;
        this.listen(p.hand.output.on('play'), ({ card, from, rotation }) => p.trick.commands.emit('place', { slot: 'south', card, from, rotation }));
        this.listen(p.top.output.on('play'), ({ card, from, rotation }) => p.trick.commands.emit('place', { slot: this.topSeat, card, from, rotation }));
        this.listen(p.trick.output.on('placed'), () => this.highlightWinner());
    }

    private portraitPoint(seat: Seat) {
        return this.parts.portraits[seat].getGlobalPosition();
    }

    private highlightWinner(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx?.contract || !ctx.trick.length) return;
        this.parts.trick.commands.emit('highlight', winningPlay(ctx.trick, ctx.contract).seat);
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const on = <T extends BridgeEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('shuffled', () => this.clearTable());
        on('cardDealt', (e) => this.onCardDealt(e));
        on('called', (e) => this.onCalled(e));
        on('passedOut', () => {
            if (!this.tableMotion) this.flash({ title: this.config.texts.passedOut });
            else for (const seat of SEATS) this.parts.portraits[seat].commands.emit('dismissSpeech');
        });
        on('contractSet', (e) => this.flash({ title: this.contractText(e.contract), subtitle: this.config.texts.seats[e.contract.declarer] }));
        on('dummyShown', (e) => this.onDummyShown(e));
        on('cardPlayed', (e) => this.onCardPlayed(e));
        on('trickTaken', (e) => this.onTrickTaken(e));
        on('handEnded', (e) => {
            if (this.tableMotion) {
                const [title, ...details] = this.resultLines(e.score, e.total);
                this.showBanner({ result: true, title, subtitle: details.pop(), details });
            }
            this.notify('handEnd', { win: e.score.ns > 0, score: e.score });
        });
        on('tableCleared', () => this.clearTable());
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed({ hands, dealQueue, dummyShown, contract, trick }: Snapshot['context']): void {
        this.clearTable();
        const coming = dealQueue.map(({ to, card }) => to + cardCode(card));
        const dealt = (seat: Seat) => hands[seat].filter((card) => !coming.includes(seat + cardCode(card)));
        this.parts.hand.commands.emit('setCards', this.sorted(dealt('south')));
        for (const seat of SEATS) {
            if (seat === 'south') continue;
            this.counts[seat] = dealt(seat).length;
            this.parts.portraits[seat].commands.emit('setBacks', this.counts[seat]);
        }
        if (dummyShown && contract) this.onDummyShown({ type: 'dummyShown', seat: dummyOf(contract), cards: hands[dummyOf(contract)] });
        for (const { seat, card } of trick) this.parts.trick.commands.emit('place', { slot: seat, card });
    }

    private counts: Record<Seat, number> = { north: 0, east: 0, west: 0, south: 0 };

    private onCardDealt({ to, card }: Emitted<'cardDealt'>): void {
        const center = this.parts.trick.getGlobalPosition();
        if (to === 'south') this.parts.hand.commands.emit('add', { card, from: center, flip: true, index: this.sortedIndex(this.parts.hand.cardData, card) });
        else this.parts.trick.commands.emit('dealTo', { to: this.portraitPoint(to) });
        if (to !== 'south') this.parts.portraits[to].commands.emit('setBacks', ++this.counts[to]);
        this.notify('cardDealt', to);
    }

    private cardKey(c: CardData): number {
        return SUIT_ORDER.indexOf(c.suit) * 20 + BRIDGE_RANKS.indexOf(c.rank);
    }

    private sortedIndex(cards: readonly CardData[], card: CardData): number {
        const i = cards.findIndex((c) => this.cardKey(c) > this.cardKey(card));
        return i === -1 ? cards.length : i;
    }

    private sorted(cards: readonly CardData[]): CardData[] {
        return [...cards].sort((a, b) => this.cardKey(a) - this.cardKey(b));
    }

    private onCalled({ seat, call }: Emitted<'called'>): void {
        this.say(seat, this.callText(call));
        this.notify('called', { seat, call });
    }

    /** After the opening lead the dummy's hand is turned face up (or, when it is not the partner's, shown in the same place). */
    private onDummyShown({ seat, cards }: Emitted<'dummyShown'>): void {
        if (seat === 'south' && !this.spectating) return; // your own hand is already open at the bottom; the partner's hidden cards stay as they are
        this.topSeat = seat;
        this.parts.portraits[seat].commands.emit('setBacks', 0);
        this.counts[seat] = 0;
        this.parts.top.commands.emit('sync', { cards: this.sorted(cards), from: this.portraitPoint(seat), open: true });
    }

    private onCardPlayed({ seat, card }: Emitted<'cardPlayed'>): void {
        this.armed = null;
        if (seat === 'south' && !this.spectating) this.parts.hand.commands.emit('play', cardCode(card));
        else if (seat === this.topSeat && isShown(this.parts.top)) this.parts.top.commands.emit('play', cardCode(card));
        else this.parts.trick.commands.emit('place', { slot: seat, card, from: this.portraitPoint(seat), flip: true });
        if (seat !== 'south') this.parts.portraits[seat].commands.emit('setBacks', Math.max(0, --this.counts[seat]));
        this.notify('cardPlayed', seat);
    }

    private onTrickTaken({ winner, side }: Emitted<'trickTaken'>): void {
        this.parts.trick.commands.emit('collect', { to: this.portraitPoint(winner) });
        this.notify('trickTaken', side);
    }

    private say(seat: Seat, text: string): void {
        this.parts.portraits[seat].commands.emit('say', { text });
    }

    private clearTable(): void {
        this.armed = null;
        this.topSeat = 'north';
        this.level = null;
        this.strain = null;
        for (const seat of SEATS) {
            this.counts[seat] = 0;
            this.parts.portraits[seat].commands.emit('setBacks', 0);
        }
        this.parts.hand.commands.emit('setCards', []);
        this.parts.top.commands.emit('setCards', []);
        this.parts.trick.commands.emit('clear');
        this.hideBanner();
    }

    // ---------------------------------------------------------------- texts

    private fmt(template: string, vars: Vars = {}): string {
        return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
    }

    /** A call as said at the portrait, or (`history`) in the short form of the bidding history. */
    private callText(call: Call, history = false): string {
        const t = this.config.texts;
        if (call.type === 'bid') return `${call.level}${t.strains[call.strain]}`;
        return (history ? t.historyCalls : t.calls)[call.type];
    }

    private contractText(contract: Contract): string {
        const mark = contract.doubled === 2 ? ' XX' : contract.doubled === 1 ? ' X' : '';
        return `${contract.level}${this.config.texts.strains[contract.strain]}${mark}`;
    }

    private signed(n: number): string {
        return n > 0 ? `+${n}` : String(n);
    }

    // ---------------------------------------------------------------- banner and menu

    private flash(message: BannerMessage): void {
        this.showBanner(message);
        this.bannerTimer = timer(FLASH_MS).subscribe(() => this.hideBanner());
    }

    private showBanner(message: BannerMessage): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
        this.parts.banner.commands.emit('show', message);
    }

    private hideBanner(): void {
        this.bannerTimer?.unsubscribe();
        this.bannerTimer = null;
        this.parts.banner.commands.emit('hide');
    }

    private openMenu(message = ''): void {
        if (this.menu) return;
        const m = this.config.texts.menu;
        const look = this.factory.menuLook;
        const menu = this.host.create(Modal, {
            texts: { title: m.title, message },
            buttons: [
                { label: m.newGame, value: 'new', assets: look.gold },
                { label: m.rules, value: 'rules', assets: look.dark },
                { label: m.back, value: 'back', assets: look.dark },
            ],
            buttonLayout: 'column',
            font: 'serif',
            textColor: look.text,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
        this.menu = menu;
        this.host.scene.add(menu);
        menu.commands.emit('setScreen', this.size);
        menu.output.on('close').subscribe((value) => this.onMenuChoice(value));
        menu.output.on('closed').subscribe(() => {
            this.closeMenu(menu);
            this.openRulesIfAsked();
        });
    }

    private onMenuChoice(value: string): void {
        if (value === 'new') this.restart();
        if (value === 'rules') this.rulesNext = true;
    }

    /** „Правила“ in the menu: the rules open once the menu has faded out (its `closed`), not after a guessed delay. */
    private openRulesIfAsked(): void {
        if (!this.rulesNext) return;
        this.rulesNext = false;
        this.openMenu(this.config.texts.rules);
    }

    private closeMenu(menu: Modal | null = this.menu): void {
        if (!menu) return;
        if (this.menu === menu) this.menu = null;
        this.host.scene.remove(menu);
        menu.destroy({ children: true });
    }

    // ---------------------------------------------------------------- logic state → components

    /** Send only changes: `key` identifies the part and aspect, `value` what it should show. */
    private once(key: unknown, value: string, apply: () => void): void {
        if (this.shown.get(key) === value) return;
        this.shown.set(key, value);
        apply();
    }

    private text(plate: { commands: { emit(name: 'setText', value: string): void } }, text: string): void {
        this.once(plate, text, () => plate.commands.emit('setText', text));
    }

    private visible(part: Parameters<typeof fadeShown>[0], on: boolean): void {
        fadeShown(part, on);
    }

    private refresh(snapshot: Snapshot | null): void {
        if (!snapshot || !this.parts) return;
        const ctx = snapshot.context;
        const p = this.parts;
        const phase = PHASES.find((tag) => snapshot.hasTag(tag)) ?? null;
        if (phase !== this.phase) {
            this.phase = phase;
            if (phase) this.notify('phase', phase);
            this.reflow();
        }
        const bidding = phase === 'bidding';
        const playing = phase === 'playing';
        const over = phase === 'handOver';
        const myCall = snapshot.matches({ hand: { bidding: 'playerCall' } });
        const myMove = snapshot.matches({ hand: { playing: 'playerMove' } });
        if (!myCall) this.level = this.strain = null;
        const legal = myCall ? legalCalls(ctx.dealer, ctx.calls, 'south') : [];

        const t = this.config.texts;
        this.text(p.header, this.fmt(t.header, { board: ctx.board, dealer: t.seats[ctx.dealer], zone: t.zones[ctx.vulnerability] }));

        for (const part of [p.history.north, p.history.east, p.history.south, p.history.west]) this.visible(part, bidding);
        for (const part of [p.levels, p.strains]) this.visible(part, bidding);
        this.visible(p.calls, bidding || over);
        // the partner's cards (backs) are on the table from the deal on; the trick area also carries the dealing and the last trick's collect
        // Spectators see the public dummy in the same row for every seat.
        const dummy = ctx.dummyShown && ctx.contract ? dummyOf(ctx.contract) : null;
        this.visible(p.top, playing && dummy !== null && (this.spectating || dummy !== 'south'));
        if (this.spectating) p.portraits.south.commands.emit('setBacks', dummy === 'south' ? 0 : ctx.hands.south.length);
        this.visible(p.trick, !bidding);
        this.visible(p.tricks, playing);
        this.visible(p.result, over && !this.tableMotion);

        if (bidding || (!playing && !over)) this.showHistory(ctx, bidding);

        this.showBars(phase, legal);
        this.showInfo(snapshot, myCall, myMove);
        if (over && !this.tableMotion && ctx.score) this.text(p.result, this.resultLines(ctx.score, ctx.total).join('\n'));
        this.refreshHands(snapshot, myMove);
        this.showTurn(snapshot);
        for (const seat of SEATS) this.once(`mark:${seat}`, String(seat === ctx.dealer), () => p.portraits[seat].commands.emit('setMark', seat === ctx.dealer ? t.dealer : null));
    }

    /** One column per seat (its name is on the plate): its calls in rounds; `…` marks the call being waited for. */
    private showHistory(ctx: Snapshot['context'], active: boolean): void {
        const offset = SEATS.indexOf(ctx.dealer);
        const rows = Math.max(1, Math.ceil((offset + ctx.calls.length + 1) / 4));
        const cells: string[][] = SEATS.map(() => Array<string>(rows).fill('—'));
        for (let i = 0; i < offset; i++) cells[i][0] = '';
        ctx.calls.forEach((record, i) => {
            const at = offset + i;
            cells[at % 4][Math.floor(at / 4)] = this.callText(record.call, true);
        });
        if (active) {
            const at = offset + ctx.calls.length;
            cells[at % 4][Math.floor(at / 4)] = '…';
        }
        SEATS.forEach((seat, column) => {
            this.text(this.parts.history[seat], cells[column].slice(-HISTORY_ROWS).join('\n'));
        });
    }

    /** Level, suit and call buttons while bidding; “next hand” when the board is over. */
    private showBars(phase: BridgePhase | null, legal: Call[]): void {
        const p = this.parts;
        const bids = legal.filter((c): c is Extract<Call, { type: 'bid' }> => c.type === 'bid');
        const has = (level: number | null, strain: Strain | null) => bids.some((b) => (level === null || b.level === level) && (strain === null || b.strain === strain));
        if (this.level !== null && !has(this.level, null)) this.level = null;
        if (this.strain !== null && !has(this.level, this.strain)) this.strain = null;
        // a level is always chosen: 1, or the lowest still allowed
        this.level ??= LEVELS.find((level) => has(level, this.strain)) ?? null;
        const bidding = phase === 'bidding';

        const show = (bar: typeof p.levels, ids: string[]) => this.once(bar, ids.join(), () => bar.commands.emit('showOnly', ids));
        show(p.levels, bidding ? LEVELS.map((l) => `L${l}`) : []);
        show(p.strains, bidding ? [...STRAINS] : []);
        show(p.calls, bidding ? ['PASS', 'DOUBLE', 'REDOUBLE', 'BID'] : phase === 'handOver' ? ['NEXT_HAND', 'RESTART'] : []);

        const enable = (bar: typeof p.levels, id: string, on: boolean) => this.once(`${id}@${bar === p.levels ? "l" : bar === p.strains ? "s" : "c"}`, String(on), () => bar.commands.emit('setEnabled', { id, enabled: on }));
        for (const level of LEVELS) enable(p.levels, `L${level}`, has(level, null));
        for (const strain of STRAINS) enable(p.strains, strain, has(null, strain));
        const select = (bar: typeof p.levels, id: string, on: boolean) => this.once(`${id}@chosen`, String(on), () => bar.commands.emit('setSelected', { id, selected: on }));
        for (const level of LEVELS) select(p.levels, `L${level}`, level === this.level);
        for (const strain of STRAINS) select(p.strains, strain, strain === this.strain);
        enable(p.calls, 'PASS', legal.some((c) => c.type === 'pass'));
        enable(p.calls, 'DOUBLE', legal.some((c) => c.type === 'double'));
        enable(p.calls, 'REDOUBLE', legal.some((c) => c.type === 'redouble'));
        const picked = this.level !== null && this.strain !== null && has(this.level, this.strain);
        enable(p.calls, 'BID', picked);
        enable(p.calls, 'NEXT_HAND', phase === 'handOver');
        const label = this.config.texts.buttons.bid + (this.level !== null || this.strain !== null ? ` ${this.level ?? '?'}${this.strain ? this.config.texts.strains[this.strain] : '?'}` : '');
        this.once('bidLabel', label, () => p.calls.commands.emit('setLabel', { id: 'BID', label }));
    }

    /** The two lines under / over the table: whose turn or the contract, and what to do now. */
    private showInfo(snapshot: Snapshot, myCall: boolean, myMove: boolean): void {
        const { context: ctx } = snapshot;
        const t = this.config.texts;
        let info = '';
        let hint = '';
        if (snapshot.hasTag('bidding')) {
            const caller = callerAfter(ctx.dealer, ctx.calls);
            info = myCall ? t.yourTurn : this.fmt(t.waiting, { who: t.seats[caller] });
            const picked = this.level !== null || this.strain !== null ? ` · ${this.level ?? '?'}${this.strain ? t.strains[this.strain] : '?'}` : '';
            hint = myCall ? t.pickLevel + picked : '';
        } else if (snapshot.hasTag('playing') && ctx.contract) {
            const c = ctx.contract;
            const who = c.declarer === 'south' ? t.declarerYou : this.fmt(c.declarer === 'north' ? t.declarerPartner : t.declarerOpponent, { who: t.seats[c.declarer] });
            info = this.fmt(t.contract, { contract: this.contractText(c), who });
            hint = this.playHint(ctx, c, myMove);
        }
        this.text(this.parts.info, info);
        this.text(this.parts.hint, hint);
        this.visible(this.parts.info, info !== '');
        this.visible(this.parts.hint, hint !== '');
        if (ctx.contract && snapshot.hasTag('playing')) this.text(this.parts.tricks, this.tricksText(ctx));
    }

    private playHint(ctx: Snapshot['context'], contract: Contract, myMove: boolean): string {
        const t = this.config.texts;
        if (myMove) {
            const from = ctx.turn === 'south' ? t.seats.south : this.fmt(t.fromDummy, { seat: t.seats[ctx.turn] });
            if (!ctx.trick.length) return this.fmt(t.lead, { from });
            const suit = t.strains[ctx.trick[0].card.suit];
            const mustFollow = ctx.hands[ctx.turn].some((c) => c.suit === ctx.trick[0].card.suit);
            return this.fmt(mustFollow ? t.follow : t.free, { suit, from });
        }
        if (!ctx.dummyShown) {
            const leader = openingLeader(contract);
            return leader === 'south' ? this.fmt(t.lead, { from: t.seats.south }) : this.fmt(t.leader, { who: t.seats[leader] });
        }
        const dummy = dummyOf(contract);
        const dummyName = t.seats[dummy];
        if (dummy === 'south') return this.fmt(t.dummyYours, { who: t.seats[contract.declarer] });
        const controller = contract.declarer === 'south' ? t.dummyPlayer : this.fmt(t.dummyBot, { who: t.seats[contract.declarer] });
        return this.fmt(t.dummyHint, { seat: dummyName, controller });
    }

    private tricksText(ctx: Snapshot['context']): string {
        const c = ctx.contract!;
        const target = c.level + 6;
        const declaring = sideOf(c.declarer);
        return this.fmt(this.config.texts.tricks, {
            us: ctx.tricks.ns,
            them: ctx.tricks.ew,
            ourTarget: declaring === 'ns' ? ` / ${target}` : '',
            theirTarget: declaring === 'ew' ? ` / ${target}` : '',
        });
    }

    /** The board's result with its breakdown, from North–South's point of view. */
    private resultLines(score: BoardScore, total: number): string[] {
        const t = this.config.texts;
        const r = t.result;
        if (!score.contract) return [r.passedOut, this.fmt(r.total, { ns: 0 }), this.fmt(r.yourSideShort, { total: this.signed(total) })];
        const sign = score.declarerSide === 'ns' ? 1 : -1;
        const outcome = score.made ? r.made : this.fmt(r.down, { n: -score.difference });
        const lines = score.made ? score.lines.map((l) => `${t.lines[l.kind]} ${this.signed(l.points * sign)}`) : [`${t.lines.undertricks} ${this.signed(score.ns)}`];
        return [
            `${this.fmt(r.contract, { contract: this.contractText(score.contract) })} · ${t.seats[score.contract.declarer]}`,
            `${this.fmt(r.tricks, { tricks: score.tricks, target: score.target })} · ${outcome}`,
            ...lines,
            this.fmt(r.total, { ns: this.signed(score.ns) }),
            this.fmt(r.yourSideShort, { total: this.signed(total) }),
        ];
    }

    /** Only legal cards can be tapped, and only the hand that is to move: yours, or the dummy's when you are the declarer. */
    private refreshHands(snapshot: Snapshot, myMove: boolean): void {
        const ctx = snapshot.context;
        const turn = ctx.turn;
        const hand = this.parts.hand.commands;
        const top = this.parts.top.commands;
        const southMove = myMove && turn === 'south';
        const topMove = myMove && ctx.dummyShown && turn === this.topSeat && turn !== 'south';
        const codes = (seat: Seat) => playableCards(ctx, seat).map(cardCode);
        this.once('hand', southMove ? `move:${codes('south').join()}` : 'wait', () => {
            hand.emit('setDisabled', !southMove);
            hand.emit('setPlayable', southMove ? codes('south') : []);
            if (!southMove) hand.emit('clearSelection');
        });
        this.once('top', topMove ? `move:${this.topSeat}:${codes(turn).join()}` : 'wait', () => {
            top.emit('setDisabled', !topMove);
            top.emit('setPlayable', topMove ? codes(turn) : []);
            if (!topMove) top.emit('clearSelection');
        });
        if (!southMove && !topMove) this.armed = null;
    }

    private showTurn(snapshot: Snapshot): void {
        const ctx = snapshot.context;
        const turn = snapshot.hasTag('bidding') ? callerAfter(ctx.dealer, ctx.calls) : snapshot.hasTag('playing') && ctx.trick.length < 4 ? ctx.turn : null;
        for (const seat of SEATS) this.once(`turn:${seat}`, String(seat === turn), () => this.parts.portraits[seat].commands.emit('setActive', seat === turn));
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit (wide one on desktop). */
    protected layout(size: SceneSize): void {
        if (this.tableMotion && !this.tableMotion.morphing) this.tableMotion.settle();
        this.size = size;
        const { width, height } = size;
        const p = this.parts;
        if (!p) return;
        p.backdrop.commands.emit('setSize', { width, height });
        this.menu?.commands.emit('setScreen', size);

        const L = isWide(size) ? WIDE : TALL;
        const fit = fitFrame(size, L.frame);
        type Part = Parameters<typeof fit.place>[0];
        /** A point of the 400-wide phone column → the frame. */
        const col = (x: number, y: number): Spot => ({ x: L.cx + (x - 200) * L.k, y: y * L.k });
        const put = (part: Part, spot: Spot, k = L.k) => {
            fit.place(part, spot.x, spot.y);
            part.scale.set(fit.scale * k);
        };
        const putCentered = (part: Part & { layoutWidth: number }, x: number, y: number) => {
            const s = col(x, y);
            put(part, { x: s.x - (part.layoutWidth / 2) * L.k, y: s.y });
        };

        put(p.menu, L.menu, 1);
        putCentered(p.header, 206, COL.header - 12);
        const summary = !!this.tableMotion && this.phase === 'handOver';
        const passed = summary && !this.logic.snapshot?.context.contract;
        for (const seat of SEATS) {
            const spot = COL.portraits[seat];
            if (this.spectating && seat === 'south' && !summary) put(p.portraits[seat], col(200, this.phase === 'playing' ? 562 : 644));
            else if (summary && seat === 'south') put(p.portraits[seat], passed ? col(26, 510) : col(200, 654));
            else put(p.portraits[seat], col(spot.x, summary ? COL.portraits.north.y : spot.y));
        }
        const fanWidth = handWidth(size, fit.scale);
        p.hand.commands.emit('setMaxWidth', fanWidth);
        p.top.commands.emit('setMaxWidth', fanWidth);
        putCentered(p.top, 200, this.tableMotion ? 165 : COL.top);
        putCentered(p.info, 200, this.phase === 'playing' ? (this.tableMotion ? 279 : COL.info) : 238);
        put(p.trick, col(200, COL.trick));
        put(p.banner, col(200, summary ? 354 : COL.trick));
        putCentered(p.tricks, 200, COL.tricks);
        const bidding = this.phase === 'bidding';
        putCentered(p.hint, 200, bidding || this.phase === 'handOver' ? COL.hintBidding : COL.hintPlaying);
        putCentered(p.levels, 200, COL.levels);
        putCentered(p.strains, 200, COL.strains);
        putCentered(p.calls, 200, summary ? 548 : COL.calls);
        putCentered(p.hand, 200, bidding || this.phase === 'handOver' ? COL.hand : 506);

        // the history and the result: in the table on a phone, beside it when wide
        const wide = L === WIDE;
        const origin = wide ? L.history : col(L.history.x, L.history.y);
        SEATS.forEach((seat, i) => put(p.history[seat], { x: origin.x + i * (HISTORY_COLUMN.width + HISTORY_COLUMN.gap) * (wide ? 1 : L.k), y: origin.y }, wide ? 1 : L.k));
        const result = wide ? L.result : col(L.result.x, L.result.y);
        put(p.result, { x: result.x - (p.result.layoutWidth / 2) * (wide ? 1 : L.k), y: result.y }, wide ? 1 : L.k);
    }
}
