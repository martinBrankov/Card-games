import { ActionBar, TrickHistory, Backdrop, Banner, CardPile, CardTable, Hand, PlayerSeat, Talon, deckCards } from '../../components';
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
    history: TrickHistory;
    playerHand: Hand;
    playerSeat: PlayerSeat;
    actions: ActionBar;
    banner: Banner;
}

const BOT_CARD_WIDTH = 46;
const TALON_CARD_WIDTH = 54;
const TRICKS_CARD_WIDTH = 40;
/** The two cards of a trick: as big as Belot's, the second overlapping the first like its table. */
const TABLE_CARD_WIDTH = 76;

/** Shared full-screen scene, with the original table as a fallback. */
const BACKGROUND = GameFactory.backgroundRole('santase');

/**
 * Creates and configures the Santase components and logic, and names the asset roles they use.
 * With a pack of the gold skin the table, seats, buttons and banner take the skin's pictures.
 */
export class SantaseFactory extends GameFactory<SantaseConfig, SantaseComponents, SantaseLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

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
            table: this.create(CardTable, { cardWidth: TABLE_CARD_WIDTH, cardScale: 1, seamless: true, assets: { cards: this.cardAssets } }),
            playerTricks: this.createTricksPile(texts.tricks + ' ›', true),
            history: this.create(TrickHistory, { texts: { ...texts.history, points: texts.points }, assets: this.cardAssets }),
            playerHand: this.createPlayerHand(),
            playerSeat: this.createSeat(playerName, gold ? gold.avatar('player') : null, gold),
            actions: this.createActionBar(gold),
            banner: this.create(Banner, { width: 300, height: 92, ...gold?.banner() }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private get cardAssets() {
        return { back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createBackdrop(gold: GoldSkin | null): Backdrop {
        return this.create(Backdrop, {
            ...(gold ? gold.cardBackdrop(this.optionalAsset(BACKGROUND), this.hasSkin(GOLD, GoldSkin.wideRoles)) : { assets: { background: { texture: this.asset('table') } } }),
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
            assets: gold ? { namePlate: gold.namePlate(), glow: gold.glow } : {},
        });
    }

    private createBotHand(): Hand {
        return this.create(Hand, {
            maxWidth: 200,
            cardWidth: BOT_CARD_WIDTH,
            spread: 0.32,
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
            cardWidth: BOT_CARD_WIDTH,
            fan: 14,
            arc: 10,
            selectMode: 'single',
            reorder: false,
            playDistance: 0,
            assets: this.cardAssets,
        });
    }

    private createTricksPile(label: string, tapLabel = false): CardPile {
        return this.create(CardPile, { faceUp: false, cardWidth: TRICKS_CARD_WIDTH, texts: { label }, showCount: true, tapLabel, assets: this.cardAssets });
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
