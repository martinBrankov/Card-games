import { distinctUntilChanged, map, timer, type Subscription } from 'rxjs';
import { fadeShown, Modal, cardCode, type BannerMessage, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { isWide, placeInTopRow } from '../base/FrameLayout';
import type { TableView } from './server';
import { nextTable, onlineBase, suggestCard, type BelotTable, type BelotTableBase } from './tableView';
import { BelotOnline, type BelotQuestion } from './BelotOnline';
import type { BelotLogic } from './BelotLogic';
import { BelotFactory, type BelotComponents } from './BelotFactory';
import { DEFAULT_BELOT_CONFIG, type BelotConfig } from './config';
import { GLASS_TALL, TALL, WIDE, type Spot } from './tableLayout';
import { legalCalls, playableCards } from './moves';
import { BELOT_RANKS, SEATS, sameCard, teamOf, trickPoints, winningPlay, type Call, type Contract, type Seat, type Team } from './rules';
import { toGamePoints, type HandScore } from './scoring';
import type { BelotEmitted, BelotPhase } from './types';

export interface BelotCommands {
    /** Start a new match. */
    restart: void;
    /** An HTML view of the table (play.html's Emerald Belot) takes over: send it `table` from now on. */
    present: void;
    /** The view's player plays a card. */
    play: CardData;
    /** The view's player calls, or goes on to the next hand / a new match. */
    act: Call | 'NEW_MATCH' | 'NEXT_HAND';
    /** The view asks for a hint: answered with `suggestion`. */
    suggest: void;
    /** The view's player answers a `question` (the value of the button). */
    answer: string;
    /** Online: leave the table and look for another one. */
    leave: void;
}

export interface BelotOutput {
    phase: BelotPhase;
    cardDealt: Seat;
    called: { seat: Seat; call: Call };
    cardPlayed: Seat;
    trickTaken: Team;
    handEnd: { win: boolean; score: HandScore };
    matchEnd: { win: boolean };
    /** The public table for an HTML view (after `present`). */
    table: BelotTable;
    /** A short line for the HTML view (a call, a banner's text). */
    notice: string;
    /** Online, for the HTML view: a line that stays until the next table; `clear`: there is no table any more. */
    standby: { text: string; clear: boolean };
    /** Online, for the HTML view: ask the player this (answered with `answer`); null: no more need to. */
    question: BelotQuestion | null;
    /** The card the bot would play for south (answer to `suggest`), or null. */
    suggestion: CardData | null;
}

export type { BelotTable, TakenTrick } from './tableView';

type Snapshot = NonNullable<BelotLogic['snapshot']>;
type Emitted<T extends BelotEmitted['type']> = Extract<BelotEmitted, { type: T }>;

const SUIT_CALLS = ['C', 'D', 'H', 'S'] as const;
const OTHER_CALLS = ['PASS', 'NT', 'AT', 'DOUBLE', 'REDOUBLE'] as const;
const PHASES: BelotPhase[] = ['dealing', 'bidding', 'playing', 'handOver', 'matchOver'];

const FLASH_MS = 1300;
const MATCH_BANNER_DELAY_MS = 2200;

/** Hand order: suits alternate colours, ranks in natural order. */
const SUIT_ORDER = ['S', 'H', 'C', 'D'];
const handOrder = (card: CardData) => SUIT_ORDER.indexOf(card.suit) * 10 + BELOT_RANKS.indexOf(card.rank);

/**
 * Belot for four: you and a bot partner against two bots, in the GPT design.
 * The factory builds the components and the logic; this class connects them:
 * - player input (suit / call buttons, two taps on a card, the menu) → logic events
 * - logic announcements (dealt, called, played, trick taken…) → component commands
 * - component output → other components (hand → trick, trick → portraits)
 */
/** The hand of the player somebody watches: so many backs. */
const faceDown = (count: number): CardData[] => BELOT_RANKS.slice(0, count).map((rank) => ({ rank, suit: 'S', hidden: true }));

export class BelotGame extends Game<BelotConfig, BelotCommands, BelotOutput> {
    private readonly factory: BelotFactory;
    /** Played through our server (null: against the bots of this page). */
    private online: BelotOnline | null = null;
    /** Who sits where: the names of the config, or of the online table. */
    private names: Record<Seat, string>;

    /** An HTML view gets the table (`present`). */
    private presenting = false;
    /** The table last sent to it. */
    private shown: BelotTable | null = null;

    // Present only the local hand and public table data. Both displays use the same game and server.
    private present(): void {
        if (this.presenting) return;
        this.presenting = true;
        if (this.online) {
            const { table, status, question } = this.online;
            if (table) this.presentOnline(table);
            else this.notify('standby', { text: status, clear: true });
            if (question) this.ask(question);
        } else this.listen(this.logic.state$, snapshot => {
            const c = snapshot.context;
            const phase = phaseOf(snapshot);
            if (!phase) return;
            const counts = { south: 0, north: 0, east: 0, west: 0 };
            for (const seat of SEATS) counts[seat] = c.hands[seat].length;
            for (const step of c.dealQueue) counts[step.to]--;
            const myTurn = snapshot.matches({ hand: 'playerMove' });
            this.show({
                phase, dealer: c.dealer, names: this.names, notes: {}, counts,
                hand: c.hands.south.slice(0, counts.south), played: [...c.won.us, ...c.won.them],
                turn: (phase === 'playing' || phase === 'bidding') && c.trick.length < 4 ? c.turn : null,
                playable: myTurn ? playableCards(c, 'south') : [],
                bids: phase === 'bidding' ? legalCalls(c, 'south') : [],
                lastCall: phase === 'bidding' ? c.calls.at(-1) : undefined,
                contract: c.contract, trick: c.trick, points: c.matchPoints, score: c.score,
            });
        });
    }

    /** Send the view the next table (with the tricks taken and who collects, worked out here). */
    private show(base: BelotTableBase): void {
        const { rules, online } = this.config.texts;
        this.shown = nextTable(this.shown, base, { rules: this.online ? rules + '\n' + online.rules : rules, online: !!this.online });
        this.notify('table', this.shown);
    }

    private presentOnline(view: TableView): void {
        if (this.presenting) this.show(onlineBase(view, this.config.texts.online));
    }

    private playFromTable(card: CardData) {
        if (this.online) return this.online.send('play', { card });
        this.logic.send({ type: 'PLAY', card });
    }

    // ---------------------------------------------------------------- online (server → components)

    /** A game through our server: what it tells goes to the table here and to the HTML view. */
    private connectOnline(url: string): void {
        const online = this.online = new BelotOnline(this.host.network!({ url }), this.config.texts.online, {
            table: (view, previous) => this.onlineView(view, previous),
            standby: (text, clear) => {
                if (clear) this.clearOnline();
                if (this.presenting) this.notify('standby', { text, clear });
                this.showBanner({ title: text }, false);
            },
            question: (question) => this.ask(question),
            notice: (title) => this.flash({ title }),
        });
        online.start();
    }

    private clearOnline(): void {
        this.shown = null;
        this.clearTable();
        this.showBars([], []);
        this.showTurn(null);
    }

    private onlineView(view: TableView, previous: TableView | null): void {
        const watching = view.watched !== undefined;
        if (watching && !previous) this.namePlayers([], view.names?.south ?? (view.bots.south ? 'Бот ' + view.bots.south : 'Играч'));
        const { texts } = this.config;
        const { names, notes } = onlineBase(view, texts.online);
        const p = this.parts;
        /** The same moment sent again (somebody left or came back): nothing new to say. */
        const news = previous?.revision !== view.revision;
        this.names = names;
        this.presentOnline(view);
        this.armedCard = null;
        this.hideBanner();
        this.placeOnlineTrick(view, previous);
        p.hand.commands.emit('sync', { cards: watching ? faceDown(view.watched!) : [...view.hand].sort((a, b) => handOrder(a) - handOrder(b)), from: p.trick.getGlobalPosition() });
        p.hand.commands.emit('setDisabled', !view.playable.length);
        p.hand.commands.emit('setPlayable', view.playable.map(cardCode));
        for (const seat of SEATS) {
            const portrait = p.portraits[seat].commands;
            if (seat !== 'south') portrait.emit('setBacks', Math.max(0, (view.watched ?? view.hand.length)
                + Number(view.trick.some(p => p.seat === 'south')) - Number(view.trick.some(p => p.seat === seat))));
            portrait.emit('setMark', seat === view.dealer ? texts.dealer : null);
            portrait.emit('setName', names[seat]);
            if (view.away?.includes(seat) && !previous?.away?.includes(seat)) this.say(seat, notes[seat] ?? '');
        }
        this.showTurn(view.turn);
        const next = view.phase === 'matchOver' ? 'NEW_MATCH' : view.phase === 'handOver' ? 'NEXT_HAND' : null;
        const bids = view.phase === 'bidding';
        this.showBars(
            bids ? [...SUIT_CALLS] : [],
            next ? [next] : bids ? OTHER_CALLS.filter((c) => (c !== 'DOUBLE' && c !== 'REDOUBLE') || view.bids.includes(c)) : []
        );
        this.enableCalls(next ? [next] : view.bids);
        if (!view.points.us && !view.points.them) p.score.commands.emit('clearRounds'); // a new match
        p.score.commands.emit('setRoundsTotal', { left: view.points.us, right: view.points.them });
        p.score.commands.emit('setDetail', view.contract ? this.contractText(view.contract) : '');
        if (news) this.announceOnline(view, previous);
        this.notify('phase', view.phase);
    }

    /** Keeps the cards already on the table, adds the new ones; a trick that left goes to its winner. */
    private placeOnlineTrick(view: TableView, previous: TableView | null): void {
        const p = this.parts;
        const continuing = previous && previous.trick.every((play, i) => {
            const next = view.trick[i];
            return next && next.seat === play.seat && sameCard(next.card, play.card);
        });
        if (!continuing) {
            if (previous?.contract && previous.trick.length === 4) this.onTrickTaken(winningPlay(previous.trick, previous.contract).seat);
            else p.trick.commands.emit('clear');
        }
        for (const { seat, card } of view.trick.slice(continuing ? previous.trick.length : 0)) {
            const from = seat === 'south' ? p.hand.cardPoint(card) : this.portraitPoint(seat);
            p.trick.commands.emit('place', { slot: seat, card, from, flip: seat !== 'south' });
        }
    }

    /** What has just been said or happened at the online table, as the local game announces it. */
    private announceOnline(view: TableView, previous: TableView | null): void {
        const { texts } = this.config;
        if (previous?.phase === 'bidding' && view.phase === 'bidding' && previous.dealer !== view.dealer) this.flash({ title: texts.allPassed });
        if (previous?.phase === 'bidding' && view.phase === 'playing' && view.contract) this.onContractSet(view.contract);
        if (view.lastCall) this.onCalled(view.lastCall);
        if (view.trick.length && view.trick.length !== (previous?.trick.length ?? 0)) this.notify('cardPlayed', view.trick[view.trick.length - 1].seat);
        if (view.said) {
            const said = [...view.said.declarations.map((kind) => texts.declarations[kind]), ...(view.said.belot ? [texts.belot] : [])];
            this.say(view.said.seat, said.join(' · '));
        }
        const { us, them } = view.points;
        if (view.phase === 'handOver' && !view.score) this.showBanner({ title: 'Край на раздаването', subtitle: us + ' : ' + them });
        if ((view.phase === 'handOver' || view.phase === 'matchOver') && view.score) this.onHandEnded(view.score);
        if (view.phase === 'matchOver') {
            this.showBanner({ title: us > them ? texts.matchWon : texts.matchLost, subtitle: us + ' : ' + them, tone: us > them ? 'success' : 'danger' });
            this.notify('matchEnd', { win: us > them });
        }
    }

    /** The online side asks: the HTML view shows it, else a dialog of the game. */
    private ask(question: BelotQuestion | null): void {
        this.closeDialog(this.question);
        if (this.presenting) return this.notify('question', question);
        if (!question) return;
        this.closeDialog(this.menu);
        this.question = this.openDialog(question, (value) => this.online?.answer(value));
    }

    private parts!: BelotComponents;
    private logic!: BelotLogic;
    private armedCard: string | null = null;
    private bannerTimer: Subscription | null = null;
    private size: SceneSize = { ...TALL.frame };
    /** Whole games (to the target score) won by each team since the page opened. */
    private readonly gamesWon: Record<Team, number> = { us: 0, them: 0 };
    private menu: Modal | null = null;
    /** The open question of the online side. */
    private question: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;

    constructor(settings: Settings<BelotConfig> | undefined, host: GameHost) {
        super('Belot', DEFAULT_BELOT_CONFIG, settings, host);
        this.factory = new BelotFactory(host, this.config);
        this.names = this.config.names;
        this.onCommand('restart', () => this.restart());
        this.onCommand('present', () => this.present());
        this.onCommand('play', (card) => this.playFromTable(card));
        this.onCommand('act', (action) => this.onAction(action));
        this.onCommand('answer', (value) => this.online?.answer(value));
        this.onCommand('leave', () => this.online?.leave());
        this.onCommand('suggest', () => this.notify('suggestion', this.shown ? suggestCard(this.shown) : null));
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindPlayerInput();
        this.bindTableFlow();
        this.bindAnnouncements();
        this.bindState();
    }

    protected run(): void {
        const url = this.host.page.param('server');
        if (url && /^wss?:\/\//.test(url) && this.host.network) {
            if (this.online) return this.online.join();
            return this.connectOnline(url);
        }
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.bannerTimer?.unsubscribe();
        for (const dialog of [this.menu, this.question]) this.closeDialog(dialog);
        this.online?.destroy();
        this.logic?.destroy();
        if (!this.parts) return;
        const parts = this.sceneOrder();
        this.host.scene.remove(...parts);
        for (const part of parts) part.destroy({ children: true });
    }

    private restart(): void {
        if (!this.isRunning) return;
        if (!this.online) this.clearTable();
        this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [
            p.backdrop,
            p.title,
            p.score,
            p.menu,
            p.trick,
            p.hand,
            p.portraits.north,
            p.portraits.west,
            p.portraits.east,
            p.portraits.south,
            p.suits,
            p.calls,
            p.banner,
        ];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const p = this.parts;
        for (const bar of [p.suits, p.calls]) this.listen(bar.output.on('action'), (id) => this.onAction(id));
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.hand.output.on('tap'), (card) => this.onCardTap(card));
    }

    private onAction(id: string): void {
        if (this.online) {
            if (id === 'NEW_MATCH') return this.online.join();
            return id === 'NEXT_HAND' ? this.online.send('next') : this.online.send('bid', { call: id });
        }
        if (id === 'NEXT_HAND' || id === 'NEW_MATCH') return this.logic.send({ type: id });
        this.logic.send({ type: 'BID', call: id as Call });
    }

    /** First tap lifts a card, the second plays it. */
    private onCardTap(card: CardData): void {
        const code = cardCode(card);
        if (this.armedCard !== code) {
            this.armedCard = code;
            return;
        }
        this.armedCard = null;
        this.playFromTable(card);
    }

    // ---------------------------------------------------------------- component → component

    private bindTableFlow(): void {
        const p = this.parts;
        this.listen(p.hand.output.on('play'), ({ card, from, rotation }) => p.trick.commands.emit('place', { slot: 'south', card, from, rotation }));
        this.listen(p.trick.output.on('placed'), () => this.highlightWinner());
    }

    private portraitPoint(seat: Seat) {
        return this.parts.portraits[seat].getGlobalPosition();
    }

    private highlightWinner(): void {
        const ctx = this.online ? this.online.table : this.logic.snapshot?.context;
        if (!ctx?.contract || !ctx.trick.length) return;
        this.parts.trick.commands.emit('highlight', winningPlay(ctx.trick, ctx.contract).seat);
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        const on = <T extends BelotEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) =>
            this.listen(this.logic.on$(type), handler);
        on('shuffled', () => this.clearTable());
        on('cardDealt', (e) => this.onCardDealt(e));
        on('called', (e) => this.onCalled(e));
        on('allPassed', () => this.flash({ title: this.config.texts.allPassed }));
        on('contractSet', (e) => this.onContractSet(e.contract));
        on('declared', (e) => this.say(e.seat, e.declarations.map((d) => this.config.texts.declarations[d.kind]).join(' · ')));
        on('belot', (e) => this.say(e.seat, this.config.texts.belot));
        on('cardPlayed', (e) => this.onCardPlayed(e));
        on('trickTaken', (e) => this.onTrickTaken(e.winner));
        on('handEnded', (e) => this.onHandEnded(e.score));
        on('matchEnded', (e) => this.onMatchEnded(e.winner));
        on('tableCleared', () => this.clearTable());
    }

    private counts: Record<Seat, number> = { north: 0, east: 0, west: 0, south: 0 };

    private onCardDealt({ to, card }: Emitted<'cardDealt'>): void {
        const center = this.parts.trick.getGlobalPosition();
        if (to === 'south') this.parts.hand.commands.emit('add', { card, from: center, flip: true, index: this.sortedIndex(card) });
        else this.parts.trick.commands.emit('dealTo', { to: this.portraitPoint(to) });
        if (to !== 'south') this.parts.portraits[to].commands.emit('setBacks', ++this.counts[to]);
        this.notify('cardDealt', to);
    }

    private sortedIndex(card: CardData): number {
        const cards = this.parts.hand.cardData;
        const i = cards.findIndex((c) => handOrder(c) > handOrder(card));
        return i === -1 ? cards.length : i;
    }

    private onContractSet(contract: Contract): void {
        this.flash({ title: this.contractText(contract), subtitle: this.names[contract.bidder] });
    }

    private onCalled({ seat, call }: { seat: Seat; call: Call }): void {
        this.say(seat, this.config.texts.calls[call]);
        this.notify('called', { seat, call });
    }

    private onCardPlayed({ seat, card }: Emitted<'cardPlayed'>): void {
        this.armedCard = null;
        if (seat === 'south') this.parts.hand.commands.emit('play', cardCode(card));
        else this.parts.trick.commands.emit('place', { slot: seat, card, from: this.portraitPoint(seat), flip: true });
        if (seat !== 'south') this.parts.portraits[seat].commands.emit('setBacks', Math.max(0, --this.counts[seat]));
        this.notify('cardPlayed', seat);
    }

    private onTrickTaken(winner: Seat): void {
        this.parts.trick.commands.emit('collect', { to: this.portraitPoint(winner) });
        this.notify('trickTaken', teamOf(winner));
    }

    private onHandEnded(score: HandScore): void {
        const t = this.config.texts;
        const win = score.gamePoints.us > score.gamePoints.them;
        this.parts.score.commands.emit('addRound', { left: score.gamePoints.us, right: score.gamePoints.them });
        const lines = [t.outcomes[score.outcome], `${t.us} +${score.gamePoints.us} · ${t.them} +${score.gamePoints.them}`];
        if (score.capot) lines.unshift(t.capot);
        this.showBanner({ title: win ? t.handWon : t.handLost, subtitle: lines.join(' · '), tone: win ? 'success' : 'danger' });
        this.notify('handEnd', { win, score });
    }

    private onMatchEnded(winner: Team): void {
        const t = this.config.texts;
        const win = winner === 'us';
        this.gamesWon[winner] += 1;
        this.showScore();
        const points = this.logic.snapshot?.context.matchPoints;
        const banner: BannerMessage = {
            title: win ? t.matchWon : t.matchLost,
            subtitle: points ? `${points.us} : ${points.them}` : '',
            tone: win ? 'success' : 'danger',
        };
        this.bannerTimer = timer(MATCH_BANNER_DELAY_MS).subscribe(() => this.showBanner(banner));
        this.notify('matchEnd', { win });
    }

    private say(seat: Seat, text: string): void {
        if (this.presenting) this.notify('notice', (seat === 'south' && this.online?.table?.watched === undefined ? 'Ти' : this.names[seat]) + ' · ' + text);
        this.parts.portraits[seat].commands.emit('say', { text });
    }

    private contractText(contract: Contract): string {
        const call = this.config.texts.calls[contract.bid];
        return contract.multiplier > 1 ? `${call} ×${contract.multiplier}` : call;
    }

    private clearTable(): void {
        this.armedCard = null;
        for (const seat of SEATS) {
            this.counts[seat] = 0;
            this.parts.portraits[seat].commands.emit('setBacks', 0);
        }
        this.parts.hand.commands.emit('setCards', []);
        this.parts.trick.commands.emit('clear');
        this.hideBanner();
    }

    // ---------------------------------------------------------------- banner and menu

    private flash(message: BannerMessage): void {
        this.showBanner(message);
        this.bannerTimer = timer(FLASH_MS).subscribe(() => this.hideBanner());
    }

    /** `notice`: the HTML view shows it too, for a moment. */
    private showBanner(message: BannerMessage, notice = true): void {
        if (this.presenting && notice) this.notify('notice', [message.title, message.subtitle].filter(Boolean).join(' · '));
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
        const { menu: m, online } = this.config.texts;
        this.menu = this.openDialog({
            title: m.title,
            message,
            buttons: [
                this.online ? { label: online.leave, value: 'leave' } : { label: m.newGame, value: 'new', gold: true },
                { label: m.rules, value: 'rules' },
                { label: m.back, value: 'back' },
            ],
        }, (value) => this.onMenuChoice(value));
    }

    /** A dialog in the design's look; it is gone when it has faded out. */
    private openDialog({ title, message, buttons }: BelotQuestion, onChoice: (value: string) => void): Modal {
        const look = this.factory.menuLook;
        const dialog = this.host.create(Modal, {
            texts: { title, message },
            buttons: buttons.map((b) => ({ label: b.label, value: b.value, assets: b.gold ? look.gold : look.dark })),
            buttonLayout: 'column',
            font: 'serif',
            textColor: look.text,
            dismissValue: 'back',
            width: 320,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
        this.host.scene.add(dialog);
        dialog.commands.emit('setScreen', this.size);
        dialog.output.on('close').subscribe(onChoice);
        dialog.output.on('closed').subscribe(() => {
            this.closeDialog(dialog);
            this.openRulesIfAsked();
        });
        return dialog;
    }

    private onMenuChoice(value: string): void {
        if (value === 'new') this.restart();
        if (value === 'leave') this.online?.leave();
        if (value === 'rules') this.rulesNext = true;
    }

    /** „Правила“ in the menu: the rules open once the menu has faded out (its `closed`), not after a guessed delay. */
    private openRulesIfAsked(): void {
        if (!this.rulesNext) return;
        this.rulesNext = false;
        this.openMenu(this.config.texts.rules + (this.online ? '\n' + this.config.texts.online.rules : ''));
    }

    private closeDialog(dialog: Modal | null): void {
        if (!dialog || dialog.destroyed) return;
        if (this.menu === dialog) this.menu = null;
        if (this.question === dialog) this.question = null;
        this.host.scene.remove(dialog);
        dialog.destroy({ children: true });
    }

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const watch = <T>(read: (s: Snapshot) => T, apply: (value: T) => void, same: (a: T, b: T) => boolean = Object.is) =>
            this.listen(this.logic.state$.pipe(map(read), distinctUntilChanged(same)), apply);
        const sameList = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

        watch(phaseOf, (phase) => {
            if (phase) this.notify('phase', phase);
        });
        watch(
            (s) => this.visibleBars(s),
            ({ suits, calls }) => this.showBars(suits, calls),
            (a, b) => sameList(a.suits, b.suits) && sameList(a.calls, b.calls)
        );
        watch(
            (s) => this.enabledCalls(s),
            (ids) => this.enableCalls(ids),
            sameList
        );
        watch(playableKey, () => this.refreshHand());
        watch(
            (s) => (s.hasTag('bidding') || s.hasTag('playing') ? s.context.turn : null),
            (turn) => this.showTurn(turn)
        );
        watch(
            (s) => s.context.dealer,
            (dealer) =>
                SEATS.forEach((seat) =>
                    this.parts.portraits[seat].commands.emit('setMark', seat === dealer ? this.config.texts.dealer : null)
                )
        );
        watch(
            (s) => `${s.context.matchPoints.us}:${s.context.matchPoints.them}`,
            () => this.showScore()
        );
        watch(
            (s) => this.contractLine(s),
            (line) => this.parts.score.commands.emit('setDetail', line)
        );
        watch(
            (s) => this.handPoints(s),
            (points) => this.parts.score.commands.emit('setCurrent', points),
            (a, b) => a.left === b.left && a.right === b.right
        );
    }

    /** Suit buttons while bidding; call buttons while bidding, then “next hand” / “new game”. */
    private visibleBars(snapshot: Snapshot): { suits: string[]; calls: string[] } {
        if (snapshot.hasTag('handOver')) return { suits: [], calls: ['NEXT_HAND'] };
        if (snapshot.hasTag('matchOver')) return { suits: [], calls: ['NEW_MATCH'] };
        if (!snapshot.hasTag('bidding')) return { suits: [], calls: [] };
        const legal = legalCalls({ ...snapshot.context, turn: 'south' }, 'south');
        return { suits: [...SUIT_CALLS], calls: OTHER_CALLS.filter((call) => call === 'PASS' || legal.includes(call)) };
    }

    private showBars(suits: string[], calls: string[]): void {
        this.parts.suits.commands.emit('showOnly', suits);
        this.parts.calls.commands.emit('showOnly', calls);
        fadeShown(this.parts.suits, suits.length > 0);
        fadeShown(this.parts.calls, calls.length > 0);
    }

    /** Calls the player may make right now (others are faded). */
    private enabledCalls(snapshot: Snapshot): string[] {
        if (snapshot.hasTag('handOver')) return ['NEXT_HAND'];
        if (snapshot.hasTag('matchOver')) return ['NEW_MATCH'];
        if (!snapshot.matches({ hand: { bidding: 'playerCall' } })) return [];
        return legalCalls(snapshot.context, 'south');
    }

    private enableCalls(enabled: string[]): void {
        for (const id of SUIT_CALLS) this.parts.suits.commands.emit('setEnabled', { id, enabled: enabled.includes(id) });
        for (const id of [...OTHER_CALLS, 'NEXT_HAND', 'NEW_MATCH'])
            this.parts.calls.commands.emit('setEnabled', { id, enabled: enabled.includes(id) });
    }

    /** Only legal cards can be tapped, and only on the player's move. */
    private refreshHand(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const myMove = snapshot.matches({ hand: 'playerMove' });
        const hand = this.parts.hand.commands;
        hand.emit('setDisabled', !myMove);
        hand.emit('setPlayable', myMove ? playableCards(snapshot.context, 'south').map(cardCode) : null);
        if (!myMove) {
            this.armedCard = null;
            hand.emit('clearSelection');
        }
    }

    private showTurn(turn: Seat | null): void {
        for (const seat of SEATS) this.parts.portraits[seat].commands.emit('setActive', seat === turn);
    }

    /** The plate shows whole games won; its column the hands of the current game and their points. */
    private showScore(): void {
        const points = this.logic.snapshot?.context.matchPoints;
        if (!points) return;
        if (points.us === 0 && points.them === 0) this.parts.score.commands.emit('clearRounds'); // a new game
        this.parts.score.commands.emit('setRoundsTotal', { left: points.us, right: points.them });
        this.parts.score.commands.emit('setScore', { left: this.gamesWon.us, right: this.gamesWon.them });
    }

    /** Points of the hand being played (game points of the tricks taken so far); its result once it is over. */
    private handPoints(snapshot: Snapshot): { left: number; right: number } {
        const { score, contract, won } = snapshot.context;
        if (score) return { left: score.gamePoints.us, right: score.gamePoints.them };
        if (!contract) return { left: 0, right: 0 };
        return {
            left: toGamePoints(trickPoints(won.us, contract), contract),
            right: toGamePoints(trickPoints(won.them, contract), contract),
        };
    }

    private contractLine(snapshot: Snapshot): string {
        const contract = snapshot.context.contract;
        if (!contract || snapshot.hasTag('bidding')) return '';
        const team = teamOf(contract.bidder) === 'us' ? this.config.texts.us : this.config.texts.them;
        return `${this.contractText(contract)} · ${team}`;
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit (wide one on desktop). */
    protected layout(size: SceneSize): void {
        this.size = size;
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        for (const dialog of [this.menu, this.question]) dialog?.commands.emit('setScreen', size);

        const L = isWide(size) ? WIDE : this.host.look.glass ? GLASS_TALL : TALL;
        const { frame } = L;
        const scale = Math.min(width / frame.width, height / frame.height);
        const left = (width - frame.width * scale) / 2;
        const top = (height - frame.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };
        const centered = (part: Parameters<typeof place>[0] & { layoutWidth: number }, spot: Spot) =>
            place(part, spot.x - part.layoutWidth / 2, spot.y);

        place(p.menu, L.menu.x, L.menu.y);
        if (!placeInTopRow(size, p.title, true)) place(p.title, L.title.x, L.title.y);
        const scoreRight = size.controlRightInset === undefined ? left + L.score.x * scale : width - size.controlRightInset;
        p.score.scale.set(scale);
        p.score.position.set(scoreRight - p.score.layoutWidth * scale, L.menu.y * scale);
        for (const seat of SEATS) {
            const { x, y } = L.portraits[seat];
            place(p.portraits[seat], x, y);
            p.portraits[seat].commands.emit('setBubbleCenter', { x: L.speech[seat].x - x, y: L.speech[seat].y - y });
        }
        place(p.trick, L.trick.x, L.trick.y);
        place(p.banner, L.trick.x, L.trick.y);
        centered(p.hand, L.hand);
        centered(p.suits, L.suits);
        centered(p.calls, L.calls);
    }
}

// ---------------------------------------------------------------- reading the snapshot

function phaseOf(snapshot: Snapshot): BelotPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}

function playableKey(snapshot: Snapshot): string {
    const myMove = snapshot.matches({ hand: 'playerMove' });
    return myMove ? `move:${playableCards(snapshot.context, 'south').map(cardCode).join()}` : 'wait';
}
