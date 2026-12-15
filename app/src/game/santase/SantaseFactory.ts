import { ActionBar, Backdrop, Banner, CardPile, CardTable, Hand, PlayerSeat, Talon, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { SantaseLogic } from './SantaseLogic';
import type { SantaseConfig } from './config';
import { DEFAULT_SANTASE_RULES, SANTASE_DECK } from './rules';

/** The 24 cards: their faces come from the pack when it has them (e.g. gold), else they are drawn. */
const DECK = deckCards(SANTASE_DECK);

/** Everything on the Santase table. */
export interface SantaseComponents {
    backdrop: Backdrop;
    botSeat: PlayerSeat;
    botHand: Hand;
    botTricks: CardPile;
    talon: Talon;
    table: CardTable;
    playerTricks: CardPile;
    playerHand: Hand;
    playerSeat: PlayerSeat;
    actions: ActionBar;
    banner: Banner;
}

const PLAYER_CARD_WIDTH = 68;
const BOT_CARD_WIDTH = 46;
const TALON_CARD_WIDTH = 54;
const TRICKS_CARD_WIDTH = 40;

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('santase');

/**
 * Creates and configures the Santase components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seats, buttons and banner take the skin's pictures.
 */
export class SantaseFactory extends GameFactory<SantaseConfig, SantaseComponents, SantaseLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    /** The gold skin, when the pack is of it (known once the pack is loaded). */
    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): SantaseLogic {
        return new SantaseLogic();
    }

    createComponents(): SantaseComponents {
        const { texts, playerName, botName } = this.config;
        const gold = this.gold;
        return {
            backdrop: this.createBackdrop(gold),
            botSeat: this.createSeat(botName, gold ? gold.avatar('right') : this.asset('opponent'), gold),
            botHand: this.createBotHand(),
            botTricks: this.createTricksPile(texts.tricks),
            talon: this.create(Talon, { cardWidth: TALON_CARD_WIDTH, texts: { label: texts.talon }, assets: this.cardAssets }),
            table: this.create(CardTable, { width: 190, height: 150, cardWidth: 66, cardScale: 1, texts: { hint: texts.hint }, assets: { felt: 0x000000, border: 0xd9b85c, cards: this.cardAssets } }),
            playerTricks: this.createTricksPile(texts.tricks),
            playerHand: this.createPlayerHand(),
            playerSeat: this.createSeat(playerName, gold ? gold.avatar('player') : null, gold),
            actions: this.createActionBar(gold),
            banner: this.create(Banner, { width: 300, height: 92, ...gold?.banner() }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private get cardAssets() {
        return { slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createBackdrop(gold: GoldSkin | null): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: gold ? 0.25 : 0.215,
            textAlpha: gold ? 0.22 : 0.3,
            ...(gold ? gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) : { assets: { background: { texture: this.asset('table') } } }),
        });
    }

    private createSeat(name: string, image: string | null, gold: GoldSkin | null): PlayerSeat {
        const matchTarget = { ...DEFAULT_SANTASE_RULES, ...this.config.rules }.matchTarget;
        return this.create(PlayerSeat, {
            texts: { name, status: '' },
            avatarSize: gold ? 56 : 44,
            image,
            score: 0,
            formatScore: (points: number) => `${points} / ${matchTarget}`,
            assets: gold ? gold.seat() : {},
        });
    }

    private createBotHand(): Hand {
        return this.create(Hand, {
            maxWidth: 200,
            cardWidth: BOT_CARD_WIDTH,
            fan: 10,
            arc: 4,
            faceUp: false,
            selectMode: 'none',
            reorder: false,
            playDistance: 0,
            assets: this.cardAssets,
        });
    }

    private createPlayerHand(): Hand {
        return this.create(Hand, {
            maxWidth: 380,
            cardWidth: PLAYER_CARD_WIDTH,
            fan: 14,
            arc: 10,
            selectMode: 'single',
            reorder: false,
            playDistance: 0,
            assets: this.cardAssets,
        });
    }

    private createTricksPile(label: string): CardPile {
        return this.create(CardPile, { faceUp: false, cardWidth: TRICKS_CARD_WIDTH, texts: { label }, showCount: true, assets: this.cardAssets });
    }

    private createActionBar(gold: GoldSkin | null): ActionBar {
        const t = this.config.texts.actions;
        const dark = gold ? { assets: gold.button('dark') } : {};
        const main = gold ? { assets: gold.button('gold') } : {};
        return this.create(ActionBar, {
            maxWidth: 380,
            ...(gold ? { buttonHeight: 44, font: 'serif' as const } : {}),
            actions: [
                { id: 'EXCHANGE_TRUMP', label: t.exchange, icon: 'refresh', variant: 'secondary', ...dark },
                { id: 'CLOSE', label: t.close, variant: 'danger', ...dark },
                { id: 'NEXT_HAND', label: t.nextHand, icon: 'play', ...main },
                { id: 'NEW_MATCH', label: t.newMatch, icon: 'refresh', ...main },
            ],
            visible: [],
        });
    }
}
