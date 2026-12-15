import { ActionBar, Backdrop, Banner, ChipStack, Hand, PlayerSeat, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin, type GoldAvatar } from '../skins/GoldSkin';
import { SvaraLogic } from './SvaraLogic';
import type { SvaraConfig } from './config';
import { DEFAULT_RULES, SVARA_DECK, type Seat } from './rules';

/** The 32 cards (7 – A): their faces come from the pack when it has them, else they are drawn. */
const DECK = deckCards(SVARA_DECK);

/** Everything on the „Свара“ table. */
export interface SvaraComponents {
    backdrop: Backdrop;
    seats: Record<Seat, PlayerSeat>;
    /** The opponents' cards, face down until the showdown. */
    opponentHands: Record<Exclude<Seat, 'you'>, Hand>;
    playerHand: Hand;
    pot: ChipStack;
    stage: TextPlate;
    hint: TextPlate;
    actions: ActionBar;
    banner: Banner;
}

export const ACTION_IDS = ['CHECK', 'BET', 'CALL', 'RAISE', 'FOLD', 'NEXT_HAND', 'NEW_GAME'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

const PLAYER_CARD_WIDTH = 80;
const OPPONENT_CARD_WIDTH = 40;
const AVATARS: Record<Seat, GoldAvatar> = { you: 'player', georgi: 'left', maria: 'right' };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('svara');

/**
 * Creates and configures the „Свара“ components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seats, plates, buttons and banner take the skin's pictures.
 */
export class SvaraFactory extends GameFactory<SvaraConfig, SvaraComponents, SvaraLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = ['avatarMaria', ...GoldSkin.cardRoles, ...GoldSkin.casinoRoles, ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): SvaraLogic {
        return new SvaraLogic();
    }

    createComponents(): SvaraComponents {
        const gold = this.gold;
        return {
            backdrop: this.createBackdrop(gold),
            seats: { you: this.createSeat('you', gold), georgi: this.createSeat('georgi', gold), maria: this.createSeat('maria', gold) },
            opponentHands: { georgi: this.createHand(OPPONENT_CARD_WIDTH, 130, false), maria: this.createHand(OPPONENT_CARD_WIDTH, 130, false) },
            playerHand: this.createHand(PLAYER_CARD_WIDTH, 300, true),
            pot: this.create(ChipStack, { assets: gold?.chips() ?? {}, amount: 0, showZero: true, chipSize: 30, format: (n: number) => `${this.config.texts.pot} ${this.config.texts.chips(n)}` }),
            stage: this.createPlate(240, 34, 0.6, gold),
            hint: this.createPlate(300, 26, 0.55, null),
            actions: this.createActionBar(gold),
            banner: this.create(Banner, { width: 300, height: 92, ...gold?.banner() }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private createBackdrop(gold: GoldSkin | null): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: 0.3,
            ...(gold ? { textAlpha: 0.16, ...gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) } : { assets: { background: { texture: this.asset('table') } } }),
        });
    }

    private createSeat(seat: Seat, gold: GoldSkin | null): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name: this.config.names[seat], status: '' },
            avatarSize: gold ? 56 : 48,
            image: gold ? (seat === 'maria' ? this.optionalAsset('avatarMaria') : null) ?? gold.avatar(AVATARS[seat]) : seat === 'you' ? null : this.asset('opponent'),
            score: this.rules.startingChips,
            formatScore: (n: number) => this.config.texts.chips(n),
            assets: gold ? gold.seat() : {},
        });
    }

    private createHand(cardWidth: number, maxWidth: number, mine: boolean): Hand {
        return this.create(Hand, {
            maxWidth,
            cardWidth,
            fan: mine ? 6 : 0,
            arc: mine ? 4 : 0,
            faceUp: mine,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) },
        });
    }

    private createPlate(width: number, height: number, fontScale: number, gold: GoldSkin | null): TextPlate {
        return this.create(TextPlate, { width, height, fontScale, texts: { text: '' }, assets: { background: gold && height > 30 ? gold.plate() : null, icon: null } });
    }

    private createActionBar(gold: GoldSkin | null): ActionBar {
        const t = this.config.texts.actions;
        const dark = gold ? { assets: gold.button('dark') } : {};
        const main = gold ? { assets: gold.button('gold') } : {};
        return this.create(ActionBar, {
            maxWidth: 380,
            ...(gold ? { buttonHeight: 46, font: 'serif' as const } : {}),
            fontSize: 15,
            actions: [
                { id: 'CHECK', label: t.check, variant: 'secondary', ...dark },
                { id: 'BET', label: t.bet(this.rules.step), ...main },
                { id: 'CALL', label: t.call(0), ...main },
                { id: 'RAISE', label: t.raise(0), variant: 'secondary', ...dark },
                { id: 'FOLD', label: t.fold, variant: 'danger', ...dark },
                { id: 'NEXT_HAND', label: t.next, icon: 'refresh', ...main },
                { id: 'NEW_GAME', label: t.newGame, icon: 'refresh', variant: 'danger', ...dark },
            ],
            visible: [],
        });
    }

    private get rules() {
        return { ...DEFAULT_RULES, ...this.config.rules };
    }
}
