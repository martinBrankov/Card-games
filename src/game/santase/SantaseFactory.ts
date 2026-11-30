import { ActionBar, Backdrop, Banner, CardPile, CardTable, Hand, PlayerSeat, Talon } from '../../components';
import { GameFactory } from '../base/GameFactory';
import type { GameAsset } from '../base/GameHost';
import { SantaseLogic } from './SantaseLogic';
import type { SantaseConfig } from './config';
import { DEFAULT_SANTASE_RULES } from './rules';

/** Asset aliases the components refer to. The files come from `config.assets`. */
export const SANTASE_ASSETS = {
    felt: 'santase/felt',
    cardBack: 'santase/card-back',
    bot: 'santase/bot',
} as const;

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

/** Creates and configures the Santase components and logic, and lists the assets they use. */
export class SantaseFactory extends GameFactory<SantaseConfig, SantaseComponents, SantaseLogic> {
    get assets(): readonly GameAsset[] {
        const files = this.config.assets;
        return [
            { alias: SANTASE_ASSETS.felt, src: files.felt },
            { alias: SANTASE_ASSETS.cardBack, src: files.cardBack },
            { alias: SANTASE_ASSETS.bot, src: files.bot },
        ];
    }

    createLogic(): SantaseLogic {
        return new SantaseLogic();
    }

    createComponents(): SantaseComponents {
        const { texts, playerName, botName } = this.config;
        return {
            backdrop: this.createBackdrop(),
            botSeat: this.createSeat(botName, SANTASE_ASSETS.bot),
            botHand: this.createBotHand(),
            botTricks: this.createTricksPile(texts.tricks),
            talon: this.create(Talon, { cardWidth: TALON_CARD_WIDTH, texts: { label: texts.talon }, assets: this.cardAssets }),
            table: this.create(CardTable, { width: 190, height: 150, cardWidth: 66, cardScale: 1, texts: { hint: texts.hint }, assets: { felt: 0x000000, border: 0xd9b85c, cards: this.cardAssets } }),
            playerTricks: this.createTricksPile(texts.tricks),
            playerHand: this.createPlayerHand(),
            playerSeat: this.createSeat(playerName, null),
            actions: this.createActionBar(),
            banner: this.create(Banner, { width: 300, height: 92 }),
        };
    }

    // ---------------------------------------------------------------- one method per kind of part

    private get cardAssets() {
        return { back: SANTASE_ASSETS.cardBack };
    }

    private createBackdrop(): Backdrop {
        const { title, subtitle } = this.config.texts;
        return this.create(Backdrop, {
            texts: { title, subtitle },
            textY: 0.215,
            textAlpha: 0.3,
            assets: { background: { texture: SANTASE_ASSETS.felt } },
        });
    }

    private createSeat(name: string, image: string | null): PlayerSeat {
        const matchTarget = { ...DEFAULT_SANTASE_RULES, ...this.config.rules }.matchTarget;
        return this.create(PlayerSeat, {
            texts: { name, status: '' },
            avatarSize: 44,
            image,
            score: 0,
            formatScore: (points: number) => `${points} / ${matchTarget}`,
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

    private createActionBar(): ActionBar {
        const t = this.config.texts.actions;
        return this.create(ActionBar, {
            maxWidth: 380,
            actions: [
                { id: 'EXCHANGE_TRUMP', label: t.exchange, icon: 'refresh', variant: 'secondary' },
                { id: 'CLOSE', label: t.close, variant: 'danger' },
                { id: 'NEXT_HAND', label: t.nextHand, icon: 'play' },
                { id: 'NEW_MATCH', label: t.newMatch, icon: 'refresh' },
            ],
            visible: [],
        });
    }
}
