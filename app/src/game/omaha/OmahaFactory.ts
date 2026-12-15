import { ActionBar, Backdrop, Banner, ChipStack, CommunityCards, Hand, PlayerSeat, Stepper, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { OmahaLogic } from './OmahaLogic';
import type { OmahaConfig } from './config';
import { DEFAULT_RULES, OMAHA_DECK, SEATS } from './rules';

const DECK = deckCards(OMAHA_DECK);

/** Everything on the Omaha table. Seat arrays are indexed 0 = you, 1 = Георги (top left), 2 = Елена (top right). */
export interface OmahaComponents {
    backdrop: Backdrop;
    seats: PlayerSeat[];
    /** Four private cards per seat. */
    holes: Hand[];
    /** Chips each seat has put in on this street. */
    bets: ChipStack[];
    /** The five places for the shared cards. */
    board: CommunityCards;
    /** Name of the street above the board. */
    street: TextPlate;
    /** „Пот 230“ – the whole pot, all the time. */
    pot: TextPlate;
    /** „За плащане 40“, „Чакай…“, or the main / side pots at the end. */
    info: TextPlate;
    /** „Вдигане до“ and the amount. */
    stepper: Stepper;
    actions: ActionBar;
    /** „Използвай 2 лични и 3 общи карти“. */
    hint: TextPlate;
    banner: Banner;
}

const CARD_WIDTH = 66;
const BOT_CARD_WIDTH = 34;
const BOARD_CARD_WIDTH = 56;

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('omaha');

/**
 * Creates and configures the Omaha components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seats, buttons and banner take the skin's pictures.
 */
export class OmahaFactory extends GameFactory<OmahaConfig, OmahaComponents, OmahaLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...GoldSkin.casinoRoles, 'dealerButton', ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): OmahaLogic {
        return new OmahaLogic();
    }

    createComponents(): OmahaComponents {
        const gold = this.gold;
        const seatIds = Array.from({ length: SEATS }, (_, i) => i);
        const t = this.config.texts;
        return {
            backdrop: this.createBackdrop(gold),
            seats: seatIds.map((i) => this.createSeat(i, gold)),
            holes: seatIds.map((i) => this.createHole(i)),
            bets: seatIds.map(() => this.createChips(0, false, 22)),
            board: this.create(CommunityCards, { slots: 5, cardWidth: BOARD_CARD_WIDTH, gap: 6, assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) } }),
            street: this.createPlate(160, 24, 0.7, null, t.streets.preflop),
            pot: this.createPlate(170, 40, 0.5, gold, `${t.pot} 0`),
            info: this.createPlate(260, 24, 0.7, null, ''),
            stepper: this.createStepper(),
            actions: this.createActionBar(gold),
            hint: this.createPlate(300, 22, 0.62, null, t.hint),
            banner: this.create(Banner, { width: 184, height: 84, ...gold?.banner() }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private get rules() {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }

    private createBackdrop(gold: GoldSkin | null): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: 0.1,
            ...(gold ? { textAlpha: 0.18, ...gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) } : { assets: { background: { texture: this.asset('table') } } }),
        });
    }

    private seatImage(seat: number, gold: GoldSkin | null): string | null {
        if (!gold) return seat === 0 ? null : this.asset('opponent');
        return gold.avatar(['player', 'left', 'right'][seat] as 'player' | 'left' | 'right');
    }

    private createSeat(seat: number, gold: GoldSkin | null): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name: this.config.names[seat], status: '' },
            avatarSize: gold ? 48 : 44,
            image: this.seatImage(seat, gold),
            score: this.rules.startingChips,
            formatScore: (chips: number) => this.money(chips),
            assets: gold ? { ...gold.seat(), dealer: this.optionalAsset('dealerButton') ?? undefined } : {},
        });
    }

    private createHole(seat: number): Hand {
        const you = seat === 0;
        return this.create(Hand, {
            maxWidth: you ? 300 : 100,
            cardWidth: you ? CARD_WIDTH : BOT_CARD_WIDTH,
            spread: you ? 1.05 : 0.45,
            fan: 0,
            arc: 0,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createPlate(width: number, height: number, fontScale: number, gold: GoldSkin | null, text: string): TextPlate {
        return this.create(TextPlate, { width, height, fontScale, texts: { text }, assets: { background: gold ? gold.plate() : null, icon: null } });
    }

    private createChips(amount: number, showZero: boolean, chipSize: number): ChipStack {
        return this.create(ChipStack, { assets: this.gold?.chips() ?? {}, amount, showZero, chipSize, maxPerColumn: 5, format: (n: number) => n.toLocaleString('bg-BG') });
    }

    private createStepper(): Stepper {
        const { bigBlind } = this.rules;
        return this.create(Stepper, { pictures: this.gold?.stepper(), value: bigBlind * 2, min: bigBlind * 2, max: this.rules.startingChips, step: this.rules.smallBlind, valueWidth: 120, format: this.money });
    }

    private createActionBar(gold: GoldSkin | null): ActionBar {
        const t = this.config.texts.actions;
        const dark = gold ? { assets: gold.button('dark') } : {};
        const main = gold ? { assets: gold.button('gold') } : {};
        return this.create(ActionBar, {
            maxWidth: 380,
            ...(gold ? { buttonHeight: 44, font: 'serif' as const } : {}),
            actions: [
                { id: 'FOLD', label: t.fold, variant: 'secondary', ...dark },
                { id: 'CALL', label: t.check, icon: 'check', ...dark },
                { id: 'POT', label: t.potMax, ...dark },
                { id: 'RAISE', label: t.raise, icon: 'plus', ...main },
                { id: 'NEXT_HAND', label: t.next, icon: 'refresh', ...main },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger', ...dark },
            ],
            visible: [],
        });
    }

    readonly money = (amount: number): string => `${amount.toLocaleString('bg-BG')} ${this.config.currency}`;
}
