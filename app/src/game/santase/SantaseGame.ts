import { distinctUntilChanged, map, timer, type Subscription } from 'rxjs';
import { cardCode, type BannerMessage, type CardData, type Hand, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import type { SantaseLogic } from './SantaseLogic';
import { SantaseFactory, type SantaseComponents } from './SantaseFactory';
import { DEFAULT_SANTASE_CONFIG, type SantaseConfig } from './config';
import { canClose, canExchange, playableCards } from './moves';
import { sortedIndex, type Side } from './rules';
import type { HandResult, SantaseEmitted, SantaseEvent, SantasePhase } from './types';

export interface SantaseCommands {
    /** Start a new match. */
    restart: void;
}

export interface SantaseOutput {
    phase: SantasePhase;
    cardDealt: Side;
    cardPlayed: Side;
    trickTaken: Side;
    marriage: { side: Side; points: number };
    handEnd: { win: boolean; gamePoints: number };
    matchEnd: { win: boolean };
}

type Snapshot = NonNullable<SantaseLogic['snapshot']>;
type ActionId = Extract<SantaseEvent, { type: 'EXCHANGE_TRUMP' | 'CLOSE' | 'NEXT_HAND' | 'NEW_MATCH' }>['type'];
type Emitted<T extends SantaseEmitted['type']> = Extract<SantaseEmitted, { type: T }>;

const PHASE_ACTIONS: Record<SantasePhase, ActionId[]> = {
    dealing: [],
    playing: ['EXCHANGE_TRUMP', 'CLOSE'],
    handOver: ['NEXT_HAND'],
    matchOver: ['NEW_MATCH'],
};
const PHASES = Object.keys(PHASE_ACTIONS) as SantasePhase[];

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 680 };
const FLASH_MS = 1200;
const MATCH_BANNER_DELAY_MS = 1800;

/** Where a card that leaves a hand should go. */
type PlayTarget = 'table' | 'talon';

/**
 * Santase (66) against a bot. The factory builds the components and the logic; this class
 * connects them:
 * - player input (two taps on a card, action bar) → logic events
 * - logic announcements (dealt, played, trick taken…) → component commands
 * - component output → other components (talon → hands, hands → table, table → trick piles)
 */
export class SantaseGame extends Game<SantaseConfig, SantaseCommands, SantaseOutput> {
    private readonly factory: SantaseFactory;
    private parts!: SantaseComponents;
    private logic!: SantaseLogic;

    /** Cards the logic dealt / drew, waiting for the talon to hand them out. */
    private readonly pendingCards: { to: Side; card: CardData }[] = [];
    private readonly playTarget: Record<Side, PlayTarget> = { player: 'table', bot: 'table' };
    private exchangingSide: Side = 'player';
    private trickWinner: Side = 'player';
    /** First tap lifts a card, the second tap on it plays it. */
    private armedCard: string | null = null;
    private bannerTimer: Subscription | null = null;

    constructor(settings: Settings<SantaseConfig> | undefined, host: GameHost) {
        super('Santase', DEFAULT_SANTASE_CONFIG, settings, host);
        this.factory = new SantaseFactory(host, this.config);
        this.onCommand('restart', () => this.restart());
    }

    protected get assetPack() {
        return this.factory.assetPack;
    }

    // ---------------------------------------------------------------- lifecycle

    protected build(): void {
        this.parts = this.factory.createComponents();
        if (this.spectating) this.parts.playerHand.matchFan(this.parts.botHand);
        this.logic = this.factory.createLogic();
        this.host.scene.add(...this.sceneOrder());
        this.bindPlayerInput();
        this.bindTableFlow();
        this.bindAnnouncements();
        this.bindState();
    }

    protected run(): void {
        this.logic.start({ rules: this.config.rules });
    }

    protected teardown(): void {
        this.bannerTimer?.unsubscribe();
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
        return [p.backdrop, p.table, p.talon, p.botTricks, p.playerTricks, p.botHand, p.botSeat, p.playerSeat, p.playerHand, p.actions, p.banner, p.history];
    }

    private handOf(side: Side): Hand {
        return side === 'player' ? this.parts.playerHand : this.parts.botHand;
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const { actions, playerHand } = this.parts;
        this.listen(this.parts.playerTricks.output.on('tap'), () => this.parts.history.commands.emit('open'));
        this.listen(actions.output.on('action'), (id) => this.logic.send({ type: id as ActionId }));
        this.listen(playerHand.output.on('tap'), (card) => this.onCardTap(card));
    }

    private onCardTap(card: CardData): void {
        const code = cardCode(card);
        if (this.armedCard !== code) {
            this.armedCard = code;
            return;
        }
        this.armedCard = null;
        this.logic.send({ type: 'PLAY', card });
    }

    // ---------------------------------------------------------------- component → component

    private bindTableFlow(): void {
        const p = this.parts;
        this.listen(p.talon.output.on('drawn'), ({ from }) => this.deliverCard(from));
        this.listen(p.talon.output.on('swapped'), ({ card, from }) => this.addToHand(this.exchangingSide, card, from));
        for (const side of ['player', 'bot'] as const) {
            this.listen(this.handOf(side).output.on('play'), ({ card, from, rotation }) => {
                if (this.playTarget[side] === 'talon') p.talon.commands.emit('swapTrump', { card, from });
                else p.table.commands.emit('place', { card, from, rotation });
            });
        }
        this.listen(p.table.output.on('collected'), (cards) => {
            const pile = this.trickWinner === 'player' ? p.playerTricks : p.botTricks;
            cards.forEach(({ card, from }, i) => pile.commands.emit('receive', { card, from, delay: i * 60 }));
        });
    }

    private deliverCard(from: { x: number; y: number }): void {
        const next = this.pendingCards.shift();
        if (next) this.addToHand(next.to, next.card, from);
    }

    /** Player's cards stay sorted and turn face up on the way; the bot's stay face down. */
    private addToHand(side: Side, card: CardData, from?: { x: number; y: number }): void {
        const hand = this.handOf(side);
        const index = side === 'player' ? sortedIndex(hand.cardData, card) : undefined;
        hand.commands.emit('add', { card, from, flip: side === 'player' && from !== undefined, index });
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const on = <T extends SantaseEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('shuffled', (e) => this.parts.talon.commands.emit('setCards', { stock: [...e.deck], trump: null }));
        on('cardDealt', (e) => this.takeFromTalon(e.to, e.card));
        on('cardDrawn', (e) => this.takeFromTalon(e.to, e.card));
        on('trumpTurned', () => this.parts.talon.commands.emit('turnTrump'));
        on('cardPlayed', (e) => this.onCardPlayed(e));
        on('marriageDeclared', (e) => this.onMarriage(e));
        on('trumpExchanged', (e) => this.onTrumpExchanged(e));
        on('talonClosed', () => this.onTalonClosed());
        on('trickTaken', (e) => this.onTrickTaken(e));
        on('handEnded', (e) => this.onHandEnded(e.result, e.matchPoints));
        on('matchEnded', (e) => this.onMatchEnded(e.winner));
        on('tableCleared', () => this.clearTable());
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed(ctx: Snapshot['context']): void {
        const p = this.parts;
        this.clearTable();
        const coming = ctx.dealQueue.map((step) => step.card);
        const dealt = (side: Side) => ctx.hands[side].filter((card) => !coming.some((c) => cardCode(c) === cardCode(card)));
        const mine = dealt('player');
        for (const card of mine) this.addToHand('player', card);
        p.botHand.commands.emit('setCards', dealt('bot'));
        // the cards still to be dealt lie on top, the first one uppermost
        p.talon.commands.emit('setCards', { stock: [...ctx.stock, ...coming.reverse()], trump: coming.length ? null : ctx.trump });
        if (ctx.closedBy) p.talon.commands.emit('close');
        for (const { card } of ctx.trick) p.table.commands.emit('place', { card });
        p.playerSeat.commands.emit('setScore', ctx.matchPoints.player);
        p.botSeat.commands.emit('setScore', ctx.matchPoints.bot);
        if (ctx.result) this.onHandEnded(ctx.result, ctx.matchPoints);
    }

    private takeFromTalon(to: Side, card: CardData): void {
        this.pendingCards.push({ to, card });
        this.parts.talon.commands.emit('draw');
        this.notify('cardDealt', to);
    }

    private onCardPlayed({ side, card }: Emitted<'cardPlayed'>): void {
        this.armedCard = null;
        this.playTarget[side] = 'table';
        this.handOf(side).commands.emit('play', cardCode(card));
        this.notify('cardPlayed', side);
    }

    private onMarriage({ side, suit, points }: Emitted<'marriageDeclared'>): void {
        const t = this.config.texts;
        const who = side === 'player' ? t.youDeclare : t.botDeclares;
        this.flash({ result: false, title: `${who} ${points}!`, subtitle: `${t.suits[suit]}  K + Q`, tone: side === 'player' ? 'success' : 'info' });
        this.notify('marriage', { side, points });
    }

    private onTrumpExchanged({ side, nine }: Emitted<'trumpExchanged'>): void {
        this.exchangingSide = side;
        this.playTarget[side] = 'talon';
        this.handOf(side).commands.emit('play', cardCode(nine));
        this.playTarget[side] = 'table';
        this.flash({ title: this.config.texts.exchanged, tone: 'info' });
    }

    private onTalonClosed(): void {
        this.parts.talon.commands.emit('close');
        this.flash({ title: this.config.texts.closed, tone: 'warning' });
    }

    private onTrickTaken({ winner, cards, points }: Emitted<'trickTaken'>): void {
        this.trickWinner = winner;
        if (winner === 'player') this.parts.history.commands.emit('add', { cards, points });
        this.parts.table.commands.emit('collect');
        this.notify('trickTaken', winner);
    }

    private onHandEnded(result: HandResult, matchPoints: Record<Side, number>): void {
        const t = this.config.texts;
        const win = result.winner === 'player';
        const score = `${result.points.player} : ${result.points.bot}`;
        this.parts.botHand.commands.emit('setFaces', this.logic.snapshot?.context.hands.bot ?? []);
        this.parts.botHand.commands.emit('reveal');
        // open already, but not for somebody who watches
        this.parts.playerHand.commands.emit('setFaces', this.logic.snapshot?.context.hands.player ?? []);
        this.parts.playerHand.commands.emit('reveal');
        this.parts.playerHand.commands.emit('setPlayable', null);
        this.showBanner({
            title: win ? t.handWon : t.handLost,
            subtitle: `${t.reasons[result.reason]} · ${score} · +${result.gamePoints} ${t.gamePoints}`,
            tone: win ? 'success' : 'danger',
        });
        this.parts.playerSeat.commands.emit('setScore', matchPoints.player);
        this.parts.botSeat.commands.emit('setScore', matchPoints.bot);
        this.notify('handEnd', { win, gamePoints: result.gamePoints });
    }

    private onMatchEnded(winner: Side): void {
        const t = this.config.texts;
        const win = winner === 'player';
        const banner = { title: win ? t.matchWon : t.matchLost, subtitle: this.matchScoreLine(), tone: win ? ('success' as const) : ('danger' as const) };
        this.bannerTimer = timer(MATCH_BANNER_DELAY_MS).subscribe(() => this.showBanner(banner));
        this.notify('matchEnd', { win });
    }

    private matchScoreLine(): string {
        const points = this.logic.snapshot?.context.matchPoints;
        return points ? `${points.player} : ${points.bot}` : '';
    }

    /** Empty hands, table and piles. */
    private clearTable(): void {
        const p = this.parts;
        this.pendingCards.length = 0;
        this.armedCard = null;
        p.playerHand.commands.emit('setCards', []);
        p.botHand.commands.emit('setCards', []);
        p.table.commands.emit('clear');
        p.playerTricks.commands.emit('setCards', []);
        p.history.commands.emit('reset');
        p.botTricks.commands.emit('setCards', []);
        p.talon.commands.emit('setCards', { stock: [], trump: null });
        this.hideBanner();
    }

    // ---------------------------------------------------------------- banner

    /** A short announcement that hides itself. */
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

    // ---------------------------------------------------------------- logic state → components

    private bindState(): void {
        const watch = <T>(read: (s: Snapshot) => T, apply: (value: T) => void, same: (a: T, b: T) => boolean = Object.is) =>
            this.listen(this.logic.state$.pipe(map(read), distinctUntilChanged(same)), apply);
        const sameList = (a: readonly string[], b: readonly string[]) => a.join() === b.join();

        watch(phaseOf, (phase) => {
            if (phase) this.notify('phase', phase);
        });
        watch((s) => this.visibleActions(s), (ids) => this.parts.actions.commands.emit('showOnly', ids), sameList);
        watch(playableKey, () => this.refreshPlayerHand());
        watch(turnOf, (turn) => this.showTurn(turn));
        watch((s) => s.context.points.player, (points) => this.parts.playerSeat.commands.emit('setStatus', this.pointsText(points)));
        watch((s) => (this.config.showBotPoints ? s.context.points.bot : 0), (points) => this.parts.botSeat.commands.emit('setStatus', this.pointsText(points)));
    }

    private visibleActions(snapshot: Snapshot): ActionId[] {
        const phase = phaseOf(snapshot);
        if (!phase) return [];
        if (phase !== 'playing') return PHASE_ACTIONS[phase];
        const ctx = snapshot.context;
        return PHASE_ACTIONS.playing.filter((id) => (id === 'EXCHANGE_TRUMP' ? canExchange(ctx, 'player') : canClose(ctx, 'player')) && snapshot.can({ type: id }));
    }

    /** Only the player's legal cards can be tapped, and only on the player's move. */
    private refreshPlayerHand(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const myMove = snapshot.matches({ hand: 'playerMove' });
        const hand = this.parts.playerHand.commands;
        hand.emit('setDisabled', !myMove);
        hand.emit('setPlayable', myMove ? playableCards(snapshot.context, 'player').map(cardCode) : null);
        if (!myMove) {
            this.armedCard = null;
            hand.emit('clearSelection');
        }
    }

    private showTurn(turn: Side | null): void {
        this.parts.playerSeat.commands.emit('setActive', { active: turn === 'player' });
        this.parts.botSeat.commands.emit('setActive', { active: turn === 'bot' });
    }

    private pointsText(points: number): string {
        return points > 0 ? `${points} ${this.config.texts.points}` : '';
    }

    // ---------------------------------------------------------------- layout

    /** The backdrop fills the scene; everything else sits on a design frame scaled to fit. */
    protected layout(size: SceneSize): void {
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        p.history.commands.emit('setSize', { width, height });
        if (isWide(size)) return this.layoutWide(size);

        const scale = Math.min(width / FRAME.width, height / FRAME.height);
        const left = (width - FRAME.width * scale) / 2;
        const top = (height - FRAME.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };

        place(p.botSeat, 6, 2);
        place(p.botHand, 116, 8);
        place(p.botTricks, FRAME.width - 32, 48);
        place(p.talon, 46, 252);
        place(p.table, 250, 252);
        place(p.banner, FRAME.width / 2, 252);
        place(p.playerHand, (FRAME.width - p.playerHand.layoutWidth) / 2, this.spectating ? 486 : 350);
        place(p.playerSeat, 14, 486);
        place(p.playerTricks, FRAME.width - 46, 538);
        place(p.actions, (FRAME.width - p.actions.layoutWidth) / 2, FRAME.height - p.actions.layoutHeight - 8);
    }

    /** Desktop: the table on its side – the bot at the top, talon left, table right, you at the bottom. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        place(p.botSeat, 300, 36);
        center(p.botHand, 600, 40);
        place(p.botTricks, 900, 96);
        place(p.talon, 330, 262);
        place(p.table, 720, 262);
        place(p.banner, 600, 262);
        center(p.playerHand, 600, 372);
        place(p.playerSeat, 210, 411);
        place(p.playerTricks, 900, 500);
        center(p.actions, 600, 560);
    }
}

// ---------------------------------------------------------------- reading the snapshot

function phaseOf(snapshot: Snapshot): SantasePhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}

function turnOf(snapshot: Snapshot): Side | null {
    if (snapshot.matches({ hand: 'playerMove' })) return 'player';
    if (snapshot.matches({ hand: 'botMove' })) return 'bot';
    return null;
}

/** Changes whenever what the player may tap changes. */
function playableKey(snapshot: Snapshot): string {
    const myMove = snapshot.matches({ hand: 'playerMove' });
    return myMove ? `move:${playableCards(snapshot.context, 'player').map(cardCode).join()}` : 'wait';
}
