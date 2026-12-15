import { ActionBar, Backdrop, Banner, CardPile, ChipStack, Hand, Picture, PlayerSeat, Stepper, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { HoldemLogic } from './HoldemLogic';
import type { HoldemConfig } from './config';
import { DEFAULT_RULES, HOLDEM_DECK, SEATS } from './rules';

const DECK = deckCards(HOLDEM_DECK);

/** Everything on the poker table. Seat arrays are indexed 0 = you, 1 = west, 2 = north, 3 = east. */
export interface HoldemComponents {
    backdrop: Backdrop;
    deck: CardPile;
    discard: CardPile;
    seats: PlayerSeat[];
    markers: Record<'dealer' | 'smallBlind' | 'bigBlind', Picture>;
    /** Two hole cards per seat. */
    holes: Hand[];
    /** Chips each seat has put in on this street. */
    bets: ChipStack[];
    board: Hand;
    pot: ChipStack;
    stepper: Stepper;
    actions: ActionBar;
    banner: Banner;
}

const CARD_WIDTH = 64;
const BOT_CARD_WIDTH = 40;
const BOARD_CARD_WIDTH = 56;

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('holdem');

/**
 * Creates and configures the poker components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seats, buttons and banner take the skin's pictures.
 */
export class HoldemFactory extends GameFactory<HoldemConfig, HoldemComponents, HoldemLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...GoldSkin.casinoRoles, ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND, 'holdemDealer', 'holdemSmallBlind', 'holdemBigBlind'];

    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): HoldemLogic {
        return new HoldemLogic();
    }

    createComponents(): HoldemComponents {
        const gold = this.gold;
        const seatIds = Array.from({ length: SEATS }, (_, i) => i);
        return {
            backdrop: this.createBackdrop(gold),
            deck: this.createPile(this.config.texts.deck),
            discard: this.createPile(this.config.texts.discard),
            seats: seatIds.map((i) => this.createSeat(i, gold)),
            markers: {
                dealer: this.createMarker('holdemDealer'),
                smallBlind: this.createMarker('holdemSmallBlind'),
                bigBlind: this.createMarker('holdemBigBlind'),
            },
            holes: seatIds.map((i) => this.createHole(i)),
            bets: seatIds.map(() => this.createChips(0, false, 24)),
            board: this.createBoard(),
            pot: this.createChips(0, false, 30),
            stepper: this.createStepper(),
            actions: this.createActionBar(gold),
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
            textY: 0.47,
            ...(gold ? { textAlpha: 0.18, ...gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) } : { assets: { background: { texture: this.asset('table') } } }),
        });
    }

    private createPile(label: string): CardPile {
        return this.create(CardPile, {
            faceUp: false,
            cardWidth: 44,
            texts: { label },
            showCount: true,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private seatImage(seat: number, gold: GoldSkin | null): string | null {
        if (!gold) return seat === 0 ? null : this.asset('opponent');
        return gold.avatar(['player', 'left', 'partner', 'right'][seat] as 'player' | 'left' | 'partner' | 'right');
    }

    /** Plain packs show the dealer as text in the status line. */
    get hasDealerMarker(): boolean {
        return this.hasRole('holdemDealer');
    }

    private createMarker(role: string): Picture {
        const marker = this.create(Picture, { image: this.optionalAsset(role), width: 24 });
        marker.visible = false;
        return marker;
    }

    private createSeat(seat: number, gold: GoldSkin | null): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name: this.config.names[seat], status: '' },
            avatarSize: gold ? 48 : 44,
            image: this.seatImage(seat, gold),
            score: this.rules.startingChips,
            formatScore: (chips: number) => this.money(chips),
            assets: gold ? gold.seat() : {},
        });
    }

    private createHole(seat: number): Hand {
        const you = seat === 0;
        return this.create(Hand, {
            maxWidth: you ? 150 : 84,
            cardWidth: you ? CARD_WIDTH : BOT_CARD_WIDTH,
            fan: you ? 10 : 8,
            arc: 2,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createBoard(): Hand {
        return this.create(Hand, {
            maxWidth: 330,
            cardWidth: BOARD_CARD_WIDTH,
            spread: 1.08,
            places: this.hasRole('cardSlot') ? 5 : undefined,
            fan: 0,
            arc: 0,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createChips(amount: number, showZero: boolean, chipSize: number): ChipStack {
        return this.create(ChipStack, { assets: this.gold?.chips() ?? {}, amount, showZero, chipSize, maxPerColumn: 5, format: this.money });
    }

    private createStepper(): Stepper {
        const { bigBlind } = this.rules;
        return this.create(Stepper, { pictures: this.gold?.stepper(), value: bigBlind * 2, min: bigBlind * 2, max: this.rules.startingChips, step: bigBlind, valueWidth: 110, format: this.money });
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
                { id: 'CALL', label: t.check, icon: 'check', ...main },
                { id: 'RAISE', label: t.raise, icon: 'plus', ...main },
                { id: 'NEXT_HAND', label: t.next, icon: 'refresh', ...main },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger', ...dark },
            ],
            visible: [],
        });
    }

    readonly money = (amount: number): string => `${amount.toLocaleString('bg-BG')} ${this.config.currency}`;
}
