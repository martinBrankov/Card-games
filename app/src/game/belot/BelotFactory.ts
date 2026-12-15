import { ActionBar, Backdrop, Banner, Hand, Picture, Portrait, TeamScore, TrickArea, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GoldSkin, type GoldAvatar } from '../skins/GoldSkin';
import { BelotLogic } from './BelotLogic';
import type { BelotConfig } from './config';
import { BELOT_DECK, type Seat } from './rules';

/** Everything on the Belot table. */
export interface BelotComponents {
    backdrop: Backdrop;
    title: Picture;
    menu: ActionBar;
    score: TeamScore;
    portraits: Record<Seat, Portrait>;
    trick: TrickArea;
    hand: Hand;
    suits: ActionBar;
    calls: ActionBar;
    banner: Banner;
}


/** The 32 cards: their faces come from the pack (card7C … cardAS) when it has them. */
const DECK = deckCards(BELOT_DECK);

const PORTRAITS: Record<Seat, { avatar: GoldAvatar; size: number; bubbleSide: 'top' | 'bottom' | 'left' | 'right' }> = {
    south: { avatar: 'player', size: 66, bubbleSide: 'top' },
    north: { avatar: 'partner', size: 84, bubbleSide: 'bottom' },
    west: { avatar: 'left', size: 74, bubbleSide: 'right' },
    east: { avatar: 'right', size: 74, bubbleSide: 'left' },
};

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('belot');

/** Creates and configures the Belot components (the GPT design, gold skin) and its logic. */
export class BelotFactory extends GameFactory<BelotConfig, BelotComponents, BelotLogic> {
    /** Belot is made for the gold skin: it needs the skin's pictures plus its own. */
    protected readonly assetRoles = [...GoldSkin.roles, ...GoldSkin.wideRoles, 'cardBack', 'title', 'menuButton', 'suitClubs', 'suitDiamonds', 'suitHearts', 'suitSpades'];
    protected readonly optionalAssetRoles = [...GoldSkin.cardRoles, ...DECK.map(cardFaceRole), BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): BelotLogic {
        return new BelotLogic();
    }

    createComponents(): BelotComponents {
        return {
            backdrop: this.create(Backdrop, this.gold.backdrop({ wide: true, cover: this.optionalAsset(BACKGROUND) })),
            title: this.create(Picture, { image: this.asset('title'), width: 170 }),
            menu: this.create(ActionBar, { maxWidth: 44, buttonHeight: 44, actions: [{ id: 'MENU', label: '', assets: this.gold.pictureButton('menuButton') }] }),
            score: this.createScore(),
            portraits: this.createPortraits(),
            trick: this.create(TrickArea, { cardWidth: 60, assets: this.cardAssets }),
            hand: this.createHand(),
            suits: this.createSuitBar(),
            calls: this.createCallBar(),
            banner: this.create(Banner, { width: 300, height: 96, ...this.gold.banner() }),
        };
    }

    /** The design's look for dialogs (the menu). */
    get menuLook() {
        return this.gold.dialog();
    }

    // ---------------------------------------------------------------- one method per kind of part

    get cardAssets(): Partial<PlayingCardAssets> {
        return { ...this.config.cards, style: 'classic', slot: this.optionalAsset('cardSlot'), badge: this.optionalAsset('badge'), back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createScore(): TeamScore {
        const { us, them, rounds, current } = this.config.texts;
        return this.create(TeamScore, {
            width: 100,
            height: 44,
            layout: 'stacked',
            expandable: true,
            texts: { left: us, right: them, rounds, current },
            assets: { background: this.gold.scorePlate() },
        });
    }

    private createPortraits(): Record<Seat, Portrait> {
        const portrait = (seat: Seat) =>
            this.create(Portrait, {
                size: PORTRAITS[seat].size,
                image: this.gold.avatar(PORTRAITS[seat].avatar),
                texts: { name: this.config.names[seat] },
                // your own portrait has no name plate (Martin's design comment)
                showLabel: seat !== 'south',
                labelWidth: 104,
                labelHeight: 28,
                bubbleSide: PORTRAITS[seat].bubbleSide,
                textColor: this.gold.cream,
                assets: this.gold.portrait(),
            });
        return { south: portrait('south'), east: portrait('east'), north: portrait('north'), west: portrait('west') };
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: 390,
            cardWidth: 74,
            fan: 10,
            arc: 14,
            selectMode: 'single',
            reorder: false,
            playDistance: 0,
            assets: this.cardAssets,
        });
    }

    private createSuitBar(): ActionBar {
        const suit = (id: string, role: string) => ({ id, label: '', assets: this.gold.pictureButton(role) });
        return this.create(ActionBar, {
            maxWidth: 4 * 46 + 3 * 10,
            buttonHeight: 46,
            gap: 10,
            actions: [suit('C', 'suitClubs'), suit('D', 'suitDiamonds'), suit('H', 'suitHearts'), suit('S', 'suitSpades')],
            visible: [],
        });
    }

    private createCallBar(): ActionBar {
        const b = this.config.texts.buttons;
        const dark = this.gold.button('dark');
        const gold = this.gold.button('gold');
        return this.create(ActionBar, {
            maxWidth: 384,
            buttonHeight: 42,
            gap: 8,
            font: 'serif',
            fontSize: 14,
            actions: [
                { id: 'PASS', label: b.pass, assets: dark },
                { id: 'NT', label: b.noTrumps, assets: dark },
                { id: 'AT', label: b.allTrumps, assets: gold },
                { id: 'DOUBLE', label: b.double, assets: dark },
                { id: 'REDOUBLE', label: b.redouble, assets: dark },
                { id: 'NEXT_HAND', label: b.nextHand, assets: gold },
                { id: 'NEW_MATCH', label: b.newMatch, assets: gold },
            ],
            visible: [],
        });
    }
}
