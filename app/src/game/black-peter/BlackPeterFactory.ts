import { ActionBar, Backdrop, Banner, CardPile, DrawRow, Hand, PlayerSeat, TextPlate, cardCode, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole, packAsset, type AssetPackRequest } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { BlackPeterLogic } from './BlackPeterLogic';
import { PETER_FACE_ROLE, PETER_PACK, type BlackPeterConfig } from './config';
import { PETER } from './rules';

/** The nine-to-ace faces of the deck; Black Peter's face is its own picture. */
const DECK = deckCards('9-A');

/** Everything on the Black Peter table. */
export interface BlackPeterComponents {
    backdrop: Backdrop;
    /** The three bots left to right. */
    seats: PlayerSeat[];
    /** You (name, count). */
    playerSeat: PlayerSeat;
    /** The face-down row to draw from. */
    row: DrawRow;
    status: TextPlate;
    discard: CardPile;
    hand: Hand;
    /** Shows Black Peter at the end. */
    reveal: Hand;
    actions: ActionBar;
    banner: Banner;
}

const CARD_WIDTH = 62;
const ROW_WIDTH = 350;

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('black-peter');

/** Creates and configures the Black Peter components and logic, and names the asset roles they use. */
export class BlackPeterFactory extends GameFactory<BlackPeterConfig, BlackPeterComponents, BlackPeterLogic> {
    protected readonly assetRoles = ['table', 'cardBack', 'opponent'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, 'avatarMaria', ...DECK.map(cardFaceRole), ...GoldSkin.roles, ...GoldSkin.wideRoles, BACKGROUND];

    /** The second pack: the picture of Black Peter. Load it before `createComponents()`. */
    get peterPack(): AssetPackRequest {
        return { pack: PETER_PACK, roles: [PETER_FACE_ROLE] };
    }

    private get gold(): GoldSkin | null {
        return this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;
    }

    createLogic(): BlackPeterLogic {
        return new BlackPeterLogic();
    }

    createComponents(): BlackPeterComponents {
        const gold = this.gold;
        const names = this.config.names;
        const t = this.config.texts;
        const avatars = [gold?.avatar('left'), this.optionalAsset('avatarMaria') ?? gold?.avatar('partner'), gold?.avatar('partner')];
        return {
            backdrop: this.create(Backdrop, {
                texts: { title: t.title, subtitle: t.subtitle },
                textY: 0.04,
                ...(gold ? { textAlpha: 0.9, ...gold.backdrop({ wide: this.hasSkin(GOLD, GoldSkin.wideRoles), cover: this.optionalAsset(BACKGROUND) }) } : { assets: { background: { texture: this.asset('table') } } }),
            }),
            seats: [1, 2, 3].map((i) => this.createSeat(names[i], avatars[i - 1] ?? this.asset('opponent'), gold)),
            playerSeat: this.createSeat(names[0], gold ? gold.avatar('player') : null, gold),
            row: this.create(DrawRow, { cardWidth: CARD_WIDTH, maxWidth: ROW_WIDTH, minHit: 44, assets: this.cardAssets() }),
            status: this.create(TextPlate, { width: 340, height: 44, texts: { text: '' }, fontScale: 0.42, color: gold?.cream ?? null, assets: { background: gold ? gold.plate('buttonDark') : null, icon: null } }),
            discard: this.create(CardPile, { faceUp: true, cardWidth: 40, texts: { label: t.discard }, showCount: true, assets: this.cardAssets() }),
            hand: this.create(Hand, { maxWidth: 340, cardWidth: 60, fan: 6, arc: 3, selectMode: 'none', reorder: false, playDistance: 0, disabled: false, assets: this.cardAssets() }),
            reveal: this.create(Hand, { maxWidth: 120, cardWidth: 96, fan: 0, arc: 0, selectMode: 'none', reorder: false, playDistance: 0, assets: this.cardAssets() }),
            actions: this.create(ActionBar, {
                maxWidth: 240,
                ...(gold ? { buttonHeight: 44, font: 'serif' as const } : {}),
                actions: [{ id: 'NEW_GAME', label: t.newGame, icon: 'refresh', ...(gold ? { assets: gold.button('gold') } : {}) }],
                visible: ['NEW_GAME'],
            }),
            banner: this.create(Banner, { width: 320, height: 92, ...gold?.banner() }),
        };
    }

    /** Card faces of the deck plus the picture of Black Peter, as a local setting for its face. */
    private cardAssets(): Partial<PlayingCardAssets> {
        return {
            slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'),
            faces: { ...this.cardFaces(DECK), [cardCode(PETER)]: packAsset(PETER_PACK, PETER_FACE_ROLE) },
        };
    }

    private createSeat(name: string, image: string | null, gold: GoldSkin | null): PlayerSeat {
        return this.create(PlayerSeat, {
            texts: { name, status: '' },
            avatarSize: gold ? 50 : 44,
            image,
            cardCount: 0,
            formatScore: (v: number) => String(v),
            assets: gold ? gold.seat() : {},
        });
    }
}
