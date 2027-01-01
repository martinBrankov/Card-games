import { distinctUntilChanged, map, timer, type Subscription } from 'rxjs';
import { cardLayoutMotion, fadeShown, Modal, cardCode, type BannerMessage, type CardData, type Settings } from '../../components';
import { Game } from '../base/Game';
import type { GameHost, SceneSize } from '../base/GameHost';
import { WIDE_FRAME, fitFrame, isWide } from '../base/FrameLayout';
import { message } from '../base/messages';
import type { ThreeFiveEightLogic } from './ThreeFiveEightLogic';
import { ThreeFiveEightFactory, type ThreeFiveEightComponents } from './ThreeFiveEightFactory';
import { DEFAULT_THREE_FIVE_EIGHT_CONFIG, type ThreeFiveEightConfig } from './config';
import { giver, playableCards } from './moves';
import { SEATS, rankValue, winningPlay, type Seat, type Trump } from './rules';
import type { Swap, ThreeFiveEightEmitted, ThreeFiveEightPhase } from './types';

export interface ThreeFiveEightCommands {
    /** Start a new game. */
    restart: void;
}

export interface ThreeFiveEightOutput {
    phase: ThreeFiveEightPhase;
    cardDealt: Seat | 'kitty';
    cardPlayed: Seat;
    trickTaken: Seat;
    handEnd: { win: boolean; result: Record<Seat, number> };
    matchEnd: { win: boolean };
}

type Snapshot = NonNullable<ThreeFiveEightLogic['snapshot']>;
type Emitted<T extends ThreeFiveEightEmitted['type']> = Extract<ThreeFiveEightEmitted, { type: T }>;

const PHASES: ThreeFiveEightPhase[] = ['dealing', 'exchanging', 'trumping', 'discarding', 'playing', 'handOver', 'matchOver'];
const OPPONENTS = ['west', 'east'] as const;
const TRUMP_IDS = ['C', 'D', 'H', 'S', 'NT'] as const;

/** The table is laid out on this design frame, scaled to fit the scene. */
const FRAME = { width: 400, height: 750 };
const TRICK_CENTER = { x: 200, y: 318 };
/** Top-left of the kitty row (centered on x). */
const KITTY_SPOT = { x: 200, y: 76 };
/** Top of the row above your hand. */
const STAGE_Y = 286;
const BANNER_SPOT = { x: 200, y: 240 };
const PORTRAIT_SPOTS: Record<Seat, { x: number; y: number }> = {
    west: { x: 66, y: 120 },
    east: { x: 334, y: 120 },
    south: { x: 200, y: 594 },
};
const FLASH_MS = 1400;

/** Hand order: suits alternate colours, ranks low → high. */
const SUIT_ORDER = ['S', 'H', 'C', 'D'];

/**
 * 3-5-8 for three: you against two bots, in the GPT design.
 * The factory builds the components and the logic; this class connects them:
 * - player input (two taps on a card, the trump / action bars, the menu) → logic events
 * - logic announcements (dealt, swapped, trump, kitty, played, trick taken…) → component commands
 * - the logic's state → what is shown (bars, hints, playable cards, names with tricks / quota)
 */
export class ThreeFiveEightGame extends Game<ThreeFiveEightConfig, ThreeFiveEightCommands, ThreeFiveEightOutput> {
    private returnTo: { x: number; y: number } | null = null;
    private readonly factory: ThreeFiveEightFactory;
    private parts!: ThreeFiveEightComponents;
    private logic!: ThreeFiveEightLogic;
    private gift: CardData | null = null;
    private armedCard: string | null = null;
    /** Cards above your hand until you confirm: the kitty (dealer) or a card you got. */
    private staged: CardData[] = [];
    /** Kitty swap: the card picked above and the one picked in the hand. */
    private pickStage: CardData | null = null;
    private pickHand: CardData | null = null;
    private bannerTimer: Subscription | null = null;
    private readonly tableMotion = cardLayoutMotion(this.host.look.tableLayout);
    private reflow() {
        if (this.tableMotion) this.tableMotion.morph(this.sceneOrder(), () => this.layout(this.size));
        else this.layout(this.size);
    }
    private size: SceneSize = { width: FRAME.width, height: FRAME.height };
    private menu: Modal | null = null;
    /** „Правила“ was chosen: show the rules when the menu is gone. */
    private rulesNext = false;

    constructor(settings: Settings<ThreeFiveEightConfig> | undefined, host: GameHost) {
        super('ThreeFiveEight', DEFAULT_THREE_FIVE_EIGHT_CONFIG, settings, host);
        this.factory = new ThreeFiveEightFactory(host, this.config);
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
        this.parts.scores.visible = false;
        this.bindPlayerInput();
        this.bindAnnouncements();
        this.bindState();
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
        this.parts.scores.commands.emit('reset');
        this.run();
    }

    private sceneOrder() {
        const p = this.parts;
        return [p.backdrop, p.menu, p.message, p.kitty, p.portraits.west, p.portraits.east, p.trick, p.hand, p.portraits.south, p.stage, p.trumps, p.actions, p.scores, p.banner];
    }

    // ---------------------------------------------------------------- player → logic

    private bindPlayerInput(): void {
        const p = this.parts;
        this.listen(p.trumps.output.on('action'), (id) => this.logic.send({ type: 'TRUMP', trump: id === 'NT' ? null : (id as Trump) }));
        this.listen(p.actions.output.on('action'), (id) => this.onAction(id));
        this.listen(p.menu.output.on('action'), () => this.openMenu());
        this.useMenu(p.menu, () => this.openMenu());
        this.listen(p.hand.output.on('tap'), (card) => this.onCardTap(card));
        this.listen(p.hand.output.on('select'), (cards) => this.onPick('hand', cards[0] ?? null));
        this.listen(p.stage.output.on('select'), (cards) => this.onPick('stage', cards[0] ?? null));
        this.listen(p.hand.output.on('play'), ({ card, from, rotation }) => p.trick.commands.emit('place', { slot: 'south', card, from, rotation }));
        this.listen(p.trick.output.on('placed'), () => this.highlightWinner());
    }

    private onAction(id: string): void {
        if (id === 'west' || id === 'east') {
            if (this.gift && this.logic.snapshot?.matches({ hand: 'playerGives' })) {
                this.logic.send({ type: 'GIVE', card: this.gift, to: id });
            }
            return;
        }
        if (id === 'CONFIRM') return this.confirm();
        if (id === 'NEW_MATCH' && this.logic.snapshot?.hasTag('matchOver')) this.parts.scores.commands.emit('reset');
        if (id === 'NEXT_HAND' || id === 'NEW_MATCH') this.logic.send({ type: id });
    }

    /** Only ordinary play uses a double tap. */
    private onCardTap(card: CardData): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot?.matches({ hand: 'playerMove' })) return;
        const code = cardCode(card);
        if (this.armedCard !== code) {
            this.armedCard = code;
            return;
        }
        this.armedCard = null;
        this.logic.send({ type: 'PLAY', card });
    }

    /** „Потвърди“: the kitty swap is done (the cards above are laid down), or the swapped card goes into the hand. */
    private confirm(): void {
        const snapshot = this.logic.snapshot;
        if (snapshot?.matches({ hand: 'playerDiscards' })) return this.logic.send({ type: 'DISCARD', cards: [...this.staged] });
        if (!snapshot?.matches({ hand: 'playerConfirms' })) return;
        this.takeStaged();
        this.logic.send({ type: 'CONFIRM' });
    }

    /** Kitty swap: a card picked above and one picked in the hand change places. */
    private onPick(where: 'hand' | 'stage', card: CardData | null): void {
        if (where === 'hand' && this.logic.snapshot?.matches({ hand: 'playerGives' })) {
            this.gift = card;
            this.showRecipients();
            return;
        }
        if (!this.logic.snapshot?.matches({ hand: 'playerDiscards' })) return;
        if (where === 'hand') this.pickHand = card;
        else this.pickStage = card;
        if (!this.pickHand || !this.pickStage) return;
        const up = this.pickStage;
        const down = this.pickHand;
        this.pickHand = this.pickStage = null;
        this.staged = this.staged.map((c) => (c === up || cardCode(c) === cardCode(up) ? down : c));
        const hand = this.parts.hand.cardData.filter((c) => cardCode(c) !== cardCode(down));
        const fromHand = this.parts.hand.cardPoint(down);
        const fromStage = this.parts.stage.cardPoint(up);
        this.parts.hand.commands.emit('sync', { cards: sortHand([...hand, up]), from: fromStage });
        this.parts.stage.commands.emit('sync', { cards: this.staged, from: fromHand });
    }

    private highlightWinner(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx?.trick.length || ctx.trump === undefined) return;
        this.parts.trick.commands.emit('highlight', winningPlay(ctx.trick, ctx.trump).seat);
    }

    // ---------------------------------------------------------------- logic announcements → components

    private bindAnnouncements(): void {
        this.listen(this.logic.resumed$, (ctx) => this.onResumed(ctx));
        const on = <T extends ThreeFiveEightEmitted['type']>(type: T, handler: (event: Emitted<T>) => void) => this.listen(this.logic.on$(type), handler);
        on('shuffled', () => this.clearTable());
        on('cardDealt', (e) => this.onCardDealt(e));
        on('swapped', (e) => this.onSwapped(e.swap));
        on('trumpChosen', (e) => this.onTrumpChosen(e.seat, e.trump));
        on('kittyTaken', (e) => this.onKittyTaken(e));
        on('discarded', (e) => this.onDiscarded(e));
        on('cardPlayed', (e) => this.onCardPlayed(e));
        on('trickTaken', (e) => this.onTrickTaken(e));
        on('handEnded', (e) => this.onHandEnded(e.result));
        on('matchEnded', (e) => this.onMatchEnded(e.winners));
        on('tableCleared', () => this.clearTable());
    }

    /** The page opened in the middle of a game: the table as it is. */
    private onResumed(ctx: Snapshot['context']): void {
        this.clearTable();
        const coming = ctx.dealQueue.map(({ to, card }) => to + cardCode(card));
        const dealt = (to: Seat | 'kitty', cards: CardData[]) => cards.filter((card) => !coming.includes(to + cardCode(card)));
        const hand = dealt('south', ctx.hands.south);
        // the kitty the dealer has just taken lies above the hand
        const taken = this.logic.snapshot?.matches({ hand: 'playerDiscards' }) ? hand.splice(-ctx.rules.kitty) : [];
        this.parts.hand.commands.emit('setCards', sortHand(hand));
        this.parts.kitty.commands.emit('setCards', dealt('kitty', ctx.kitty));
        if (taken.length) this.onKittyTaken({ type: 'kittyTaken', seat: 'south', cards: taken });
        if (ctx.awaitingConfirm && ctx.lastSwap) this.onSwapped(ctx.lastSwap);
        for (const { seat, card } of ctx.trick) this.parts.trick.commands.emit('place', { slot: seat, card });
    }

    private onCardDealt({ to, card }: Emitted<'cardDealt'>): void {
        const center = this.parts.trick.getGlobalPosition();
        if (to === 'south') this.parts.hand.commands.emit('add', { card, from: center, flip: true, index: this.sortedIndex(card) });
        else if (to === 'kitty') this.parts.kitty.commands.emit('add', { card, from: center });
        else this.parts.trick.commands.emit('dealTo', { to: this.portraitPoint(to) });
        this.notify('cardDealt', to);
    }

    /**
     * A swap that involves you waits above your hand until you confirm: the card you got
     * (the card you must give back is lit in your hand) or the card you got back.
     */
    private onSwapped(swap: Swap): void {
        this.gift = null;
        this.returnTo = swap.to === 'south' ? this.portraitPoint(swap.from) : null;
        const t = this.config.texts;
        const names = this.config.names;
        const show = (c: CardData) => `${c.rank}${t.suits[c.suit]}`;
        const fill = (text: string) => text.replace('{from}', names[swap.from]).replace('{to}', names[swap.to]).replace('{given}', show(swap.given)).replace('{returned}', show(swap.returned));
        const logicHand = this.logic.snapshot?.context.hands.south ?? [];
        if (swap.from === 'south') {
            // gave a card: what came back waits above
            this.parts.hand.commands.emit('sync', { cards: sortHand(logicHand.filter((c) => cardCode(c) !== cardCode(swap.returned))), from: this.portraitPoint(swap.to), to: this.portraitPoint(swap.to) });
            this.stage([swap.returned], swap.to);
            this.explain(fill(t.returnedHint.title), fill(t.returnedHint.subtitle));
        } else if (swap.to === 'south') {
            // got a card: it waits above, the card to give back stays lit in the hand until you confirm
            const before = cardCode(swap.returned) === cardCode(swap.given) ? logicHand : [...logicHand.filter((c) => cardCode(c) !== cardCode(swap.given)), swap.returned];
            this.parts.hand.commands.emit('sync', { cards: sortHand(before), from: this.portraitPoint(swap.from) });
            this.stage([swap.given], swap.from);
            this.explain(fill(t.receiveHint.title), fill(t.receiveHint.subtitle));
        } else {
            const from = this.portraitPoint(swap.from), to = this.portraitPoint(swap.to);
            this.parts.hand.commands.emit('transfer', { from, to });
            this.parts.hand.commands.emit('transfer', { from: to, to: from });
            this.say(swap.from, t.gives);
        }
    }

    /** Cards fly face up to the row above the hand. */
    private stage(cards: CardData[], from: Seat | 'kitty'): void {
        const point = from === 'kitty' ? this.parts.kitty.cardPoint() : this.portraitPoint(from);
        this.staged = [...cards];
        this.parts.stage.commands.emit('setCards', []);
        for (const card of cards) this.parts.stage.commands.emit('add', { card, from: point, flip: true });
        this.reflow();
    }

    /** After „Потвърди“: the cards above that are now yours fly into the hand. */
    private takeStaged(): void {
        const logicHand = this.logic.snapshot?.context.hands.south ?? [];
        const from = this.parts.stage.cardPoint();
        this.staged = [];
        this.parts.stage.commands.emit('setCards', []);
        this.parts.hand.commands.emit('sync', { cards: sortHand(logicHand), from, to: this.returnTo ?? from });
        this.returnTo = null;
        this.hideBanner();
    }

    private onTrumpChosen(seat: Seat, trump: Trump): void {
        const text = this.trumpText(trump);
        this.say(seat, text);
        this.flash({ title: text, subtitle: this.config.names[seat] });
    }

    /** The kitty opens for the dealer: yours goes face up above your hand; a bot's flies to it face down. */
    private onKittyTaken({ seat, cards }: Emitted<'kittyTaken'>): void {
        if (seat === 'south') {
            this.stage(cards, 'kitty');
            this.explain(this.config.texts.kittyHint.title, this.config.texts.kittyHint.subtitle);
        } else for (const [i] of cards.entries()) this.parts.trick.commands.emit('dealTo', { from: this.parts.kitty.cardPoint(), to: this.portraitPoint(seat), delay: i * 80 });
        this.parts.kitty.commands.emit('setCards', []);
    }

    private onDiscarded({ seat }: Emitted<'discarded'>): void {
        if (seat === 'south') {
            this.staged = [];
            this.pickHand = this.pickStage = null;
            const to = this.parts.kitty.cardPoint();
            this.parts.stage.commands.emit('sync', { cards: [], from: to, to });
            this.hideBanner();
            this.syncHand();
        } else this.say(seat, this.config.texts.laysDown);
    }

    private onCardPlayed({ seat, card }: Emitted<'cardPlayed'>): void {
        this.armedCard = null;
        if (seat === 'south' && !this.spectating) this.parts.hand.commands.emit('play', cardCode(card));
        else this.parts.trick.commands.emit('place', { slot: seat, card, from: this.portraitPoint(seat), flip: true });
        this.notify('cardPlayed', seat);
    }

    private onTrickTaken({ winner }: Emitted<'trickTaken'>): void {
        this.parts.trick.commands.emit('collect', { to: this.portraitPoint(winner) });
        this.notify('trickTaken', winner);
    }

    private onHandEnded(result: Record<Seat, number>): void {
        const t = this.config.texts;
        const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
        this.parts.scores.commands.emit('addRound', SEATS.map((s) => result[s]));
        if (this.tableMotion) {
            this.hideBanner();
            this.parts.scores.commands.emit('setResult', t.handOver);
            this.reflow();
        } else this.flash({ title: t.handOver, subtitle: SEATS.map((s) => `${this.config.names[s]} ${sign(result[s])}`).join(' · '), tone: result.south >= 0 ? 'success' : 'danger' }, FLASH_MS * 2);
        this.notify('handEnd', { win: result.south >= 0, result });
    }

    private onMatchEnded(winners: Seat[]): void {
        const t = this.config.texts;
        const win = winners.includes('south');
        const title = win ? t.matchWon : t.matchLost.replace('{names}', winners.map((s) => this.config.names[s]).join(', '));
        if (this.tableMotion) this.parts.scores.commands.emit('setResult', title);
        else this.showBanner({ result: true, title, tone: win ? 'success' : 'danger' });
        this.notify('matchEnd', { win });
    }

    // ---------------------------------------------------------------- helpers

    private portraitPoint(seat: Seat) {
        return this.parts.portraits[seat].getGlobalPosition();
    }

    private say(seat: Seat, text: string): void {
        this.parts.portraits[seat].commands.emit('say', { text });
    }

    private trumpText(trump: Trump): string {
        const t = this.config.texts;
        return trump ? `${t.trump} ${t.suits[trump]}` : t.noTrumps;
    }

    private sortedIndex(card: CardData): number {
        const cards = this.parts.hand.cardData;
        const i = cards.findIndex((c) => handKey(c) > handKey(card));
        return i === -1 ? cards.length : i;
    }

    /** Put the player's hand as the logic has it (after a swap or laying down). */
    private syncHand(): void {
        const cards = this.logic.snapshot?.context.hands.south ?? [];
        this.parts.hand.commands.emit('sync', { cards: sortHand(cards), from: this.parts.stage.cardPoint() });
    }

    private clearTable(): void {
        this.returnTo = null;
        this.gift = null;
        this.armedCard = null;
        this.staged = [];
        this.pickHand = this.pickStage = null;
        this.parts.hand.commands.emit('setCards', []);
        this.parts.stage.commands.emit('setCards', []);
        this.parts.kitty.commands.emit('setCards', []);
        this.parts.trick.commands.emit('clear');
        this.hideBanner();
    }

    // ---------------------------------------------------------------- banner and menu

    private flash(message: BannerMessage, ms = FLASH_MS): void {
        this.showBanner(message);
        this.bannerTimer = timer(ms).subscribe(() => this.hideBanner());
    }

    /** What to do now, in the line over the table; it stays until the next message or `hideBanner`. */
    private explain(...lines: string[]): void {
        this.hideBanner();
        this.parts.message.commands.emit('setText', message(...lines));
    }

    private showBanner(banner: BannerMessage): void {
        this.hideBanner();
        this.parts.banner.commands.emit('show', banner);
    }

    private hideBanner(): void {
        this.parts.message.commands.emit('setText', '');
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
            width: 330,
            assets: { dialog: look.dialog, dim: 0.6 },
        });
        this.menu = menu;
        this.host.scene.add(menu);
        menu.commands.emit('setScreen', this.size);
        menu.output.on('close').subscribe((value) => {
            if (value === 'new') this.restart();
            if (value === 'rules') this.rulesNext = true;
        });
        menu.output.on('closed').subscribe(() => {
            this.closeMenu(menu);
            this.openRulesIfAsked();
        });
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

    private bindState(): void {
        const watch = <T>(pick: (s: Snapshot) => T, apply: (value: T) => void, same: (a: T, b: T) => boolean = Object.is) =>
            this.listen(this.logic.state$.pipe(map(pick), distinctUntilChanged(same)), apply);

        if (this.spectating) this.listen(this.logic.state$, ({ context }) => {
            for (const seat of SEATS) this.parts.portraits[seat].commands.emit('setBacks', context.hands[seat].length);
        });
        watch(phaseOf, (phase) => phase && this.notify('phase', phase));
        watch(barsOf, (bars) => this.showBars(bars), (a, b) => a.join() === b.join());
        watch(hintOf, (hint) => this.showHint(hint));
        watch(playableKey, () => this.refreshHand());
        watch((s) => (s.hasTag('playing') ? s.context.turn : giverOrNull(s)), (turn) => SEATS.forEach((seat) => this.parts.portraits[seat].commands.emit('setActive', seat === turn)));
        watch((s) => exchangeKey(s) + SEATS.map((seat) => `${s.context.tricks[seat]}/${s.context.quotas[seat]}`).join(), () => this.showNames());
        watch((s) => `${s.context.dealer}:${String(s.context.trump)}`, () => this.showDealer());
        watch((s) => s.hasTag('handOver') || s.hasTag('matchOver'), (over) => {
            fadeShown(this.parts.scores, over);
            fadeShown(this.parts.trick, !over);
        });
    }

    private showBars(bars: string[]): void {
        const p = this.parts;
        const trumps = bars.filter((id) => (TRUMP_IDS as readonly string[]).includes(id));
        const actions = bars.filter((id) => !trumps.includes(id));
        p.trumps.commands.emit('showOnly', trumps);
        p.actions.commands.emit('showOnly', actions);
        fadeShown(p.trumps, trumps.length > 0);
        fadeShown(p.actions, actions.length > 0);
        this.reflow();
    }

    private showRecipients(): void {
        const { texts, names } = this.config;
        const pending = this.logic.snapshot!.context.exchanges;
        const players: string[] = [];
        for (const id of OPPONENTS) {
            const count = pending.filter((e) => e.from === 'south' && e.to === id).length;
            if (!count) continue;
            const label = `${names[id]} × ${count}`;
            players.push(label);
            this.parts.actions.commands.emit('setLabel', { id, label });
            this.parts.actions.commands.emit('setEnabled', { id, enabled: !!this.gift });
        }
        const title = this.gift ? texts.chooseRecipient.replace('{card}', this.gift.rank + texts.suits[this.gift.suit]) : texts.giveHint;
        this.explain(texts.drawing.replace('{players}', players.join(' · ')), title);
    }

    private showHint(hint: string | null): void {
        if (!hint) return;
        const t = this.config.texts;
        if (hint === 'trump') this.explain(t.trumpHint);
        else if (hint.startsWith('give:')) this.showRecipients();
        else {
            const { from } = this.logic.snapshot!.context.exchanges[0];
            this.explain(t.taking.replace('{from}', this.config.names[from]));
        }
    }

    /** Only legal cards can be tapped, and only when it is the player's move or gift. */
    private refreshHand(): void {
        const snapshot = this.logic.snapshot;
        if (!snapshot) return;
        const hand = this.parts.hand.commands;
        const myMove = snapshot.matches({ hand: 'playerMove' });
        const myGift = snapshot.matches({ hand: 'playerGives' });
        const discarding = snapshot.matches({ hand: 'playerDiscards' });
        const swap = snapshot.matches({ hand: 'playerConfirms' }) ? snapshot.context.lastSwap : null;
        hand.emit('setDisabled', !(myMove || myGift || discarding));
        // the card you must give back is lit while a swap waits for „Потвърди“
        const lit = swap?.to === 'south' && cardCode(swap.returned) !== cardCode(swap.given) ? [cardCode(swap.returned)] : null;
        hand.emit('setPlayable', myMove ? playableCards(snapshot.context, 'south').map(cardCode) : lit);
        if (!myMove && !myGift) this.armedCard = null;
    }

    /** Name plates: name and tricks taken / quota once the deal is set. */
    private showNames(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        for (const seat of SEATS) {
            if (seat !== 'south' && this.logic.snapshot?.hasTag('exchanging')) {
                const remaining = ctx.exchanges.filter((e) => (e.from === 'south' && e.to === seat) || (e.to === 'south' && e.from === seat)).length;
                this.parts.portraits[seat].commands.emit('setName', remaining ? `${this.config.names[seat]} × ${remaining}` : this.config.names[seat]);
                continue;
            }
            const quota = ctx.quotas[seat];
            this.parts.portraits[seat].commands.emit('setName', quota ? `${this.config.names[seat]} ${ctx.tricks[seat]}/${quota}` : this.config.names[seat]);
        }
    }

    /** The dealer's mark: „Р“, then the trump suit once chosen. */
    private showDealer(): void {
        const ctx = this.logic.snapshot?.context;
        if (!ctx) return;
        const t = this.config.texts;
        const mark = ctx.trump === undefined ? t.dealer : ctx.trump ? t.suits[ctx.trump] : t.noTrumpsMark;
        for (const seat of SEATS) this.parts.portraits[seat].commands.emit('setMark', seat === ctx.dealer ? mark : null);
    }

    // ---------------------------------------------------------------- layout

    protected layout(size: SceneSize): void {
        if (this.tableMotion && !this.tableMotion.morphing) this.tableMotion.settle();
        this.size = size;
        const { width, height } = size;
        const p = this.parts;
        p.backdrop.commands.emit('setSize', { width, height });
        this.menu?.commands.emit('setScreen', size);
        if (isWide(size)) return this.layoutWide(size);

        const scale = Math.min(width / FRAME.width, height / FRAME.height);
        const left = (width - FRAME.width * scale) / 2;
        const top = (height - FRAME.height * scale) / 2;
        const place = (part: { position: { set(x: number, y: number): void }; scale: { set(v: number): void } }, x: number, y: number) => {
            part.position.set(left + x * scale, top + y * scale);
            part.scale.set(scale);
        };

        place(p.menu, 10, 8);
        place(p.message, (FRAME.width - p.message.layoutWidth) / 2, 14);
        for (const seat of SEATS) place(p.portraits[seat], PORTRAIT_SPOTS[seat].x, PORTRAIT_SPOTS[seat].y);
        place(p.kitty, KITTY_SPOT.x - p.kitty.layoutWidth / 2, KITTY_SPOT.y);
        place(p.stage, (FRAME.width - p.stage.layoutWidth) / 2, STAGE_Y);
        place(p.trick, TRICK_CENTER.x, TRICK_CENTER.y);
        place(p.banner, BANNER_SPOT.x, BANNER_SPOT.y);
        place(p.scores, (FRAME.width - p.scores.layoutWidth) / 2, this.tableMotion ? 370 - p.scores.layoutHeight / 2 : 304);
        // Use the side margins left by height-limited phones while keeping the avatar clear.
        const handScale = Math.min(width / p.hand.layoutWidth, scale * 1.14);
        p.hand.scale.set(handScale);
        p.hand.position.set((width - p.hand.layoutWidth * handScale) / 2, top + 400 * scale);
        place(p.trumps, (FRAME.width - p.trumps.layoutWidth) / 2, 652);
        place(p.actions, (FRAME.width - p.actions.layoutWidth) / 2, 706);
    }

    /** Desktop: the table on its side – the two bots left and right, the kitty at the top, you at the bottom. */
    private layoutWide(size: SceneSize): void {
        const p = this.parts;
        const { place, center } = fitFrame(size, WIDE_FRAME);
        place(p.menu, 18, 14);
        center(p.message, 600, 4);
        const portraits: Record<Seat, { x: number; y: number }> = { west: { x: 250, y: 200 }, east: { x: 950, y: 200 }, south: { x: 330, y: 462 } };
        for (const seat of SEATS) place(p.portraits[seat], portraits[seat].x, portraits[seat].y);
        center(p.kitty, 600, 36);
        center(p.stage, 600, 234);
        place(p.trick, 600, 250);
        place(p.banner, 600, 200);
        place(p.scores, 600 - p.scores.layoutWidth / 2, this.tableMotion ? 350 - p.scores.layoutHeight / 2 : 264);
        center(p.hand, 600, 350);
        center(p.trumps, 600, 506);
        center(p.actions, 600, 560);
    }
}

// ---------------------------------------------------------------- reading the snapshot

function sortHand(cards: readonly CardData[]): CardData[] {
    return [...cards].sort((a, b) => handKey(a) - handKey(b));
}

function handKey(card: CardData): number {
    return SUIT_ORDER.indexOf(card.suit) * 20 + rankValue(card);
}

function phaseOf(snapshot: Snapshot): ThreeFiveEightPhase | null {
    return PHASES.find((phase) => snapshot.hasTag(phase)) ?? null;
}

/** Buttons for now: trump choice, „lay down“, next deal / new game. */
function barsOf(snapshot: Snapshot): string[] {
    if (snapshot.matches({ hand: 'playerGives' })) {
        return OPPONENTS.filter((id) => snapshot.context.exchanges.some((e) => e.from === 'south' && e.to === id));
    }
    if (snapshot.matches({ hand: 'playerTrump' })) return [...TRUMP_IDS];
    if (snapshot.matches({ hand: 'playerDiscards' }) || snapshot.matches({ hand: 'playerConfirms' })) return ['CONFIRM'];
    if (snapshot.hasTag('handOver')) return ['NEXT_HAND'];
    if (snapshot.hasTag('matchOver')) return ['NEW_MATCH'];
    return [];
}

function exchangeKey(snapshot: Snapshot): string {
    return snapshot.hasTag('exchanging') ? 'exchange:' + snapshot.context.exchanges.map((e) => e.from + e.to).join() : '';
}

function hintOf(snapshot: Snapshot): string | null {
    if (snapshot.matches({ hand: 'botGives' }) && snapshot.context.exchanges[0]?.to === 'south') return exchangeKey(snapshot);
    if (snapshot.matches({ hand: 'playerGives' })) return `give:${snapshot.context.exchanges.length}`;
    if (snapshot.matches({ hand: 'playerTrump' })) return 'trump';
    return null;
}

function giverOrNull(snapshot: Snapshot): Seat | null {
    if (snapshot.matches({ hand: 'playerConfirms' })) return snapshot.context.lastSwap?.from ?? null;
    return snapshot.hasTag('exchanging') ? giver(snapshot.context) : snapshot.hasTag('trumping') || snapshot.hasTag('discarding') ? snapshot.context.dealer : null;
}

function playableKey(snapshot: Snapshot): string {
    if (snapshot.matches({ hand: 'playerMove' })) return `move:${playableCards(snapshot.context, 'south').map(cardCode).join()}`;
    if (snapshot.matches({ hand: 'playerGives' })) return `give:${snapshot.context.exchanges.length}`;
    if (snapshot.matches({ hand: 'playerDiscards' })) return 'discard';
    if (snapshot.matches({ hand: 'playerConfirms' })) return `confirm:${snapshot.context.exchanges.length}`;
    return 'wait';
}
