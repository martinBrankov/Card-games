import { Modal, ActionBar, Backdrop, Banner, Hand, Picture, Portrait, TeamScore, TrickArea, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GoldSkin, type GoldAvatar, type GoldDialog } from '../skins/GoldSkin';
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
    south: { avatar: 'player', size: 58, bubbleSide: 'top' },
    north: { avatar: 'partner', size: 70, bubbleSide: 'bottom' },
    west: { avatar: 'left', size: 66, bubbleSide: 'right' },
    east: { avatar: 'right', size: 66, bubbleSide: 'left' },
};

/** Shared full-screen scene, with the original table as a fallback. */
const BACKGROUND = GameFactory.backgroundRole('belot');

/** Creates and configures the Belot components (the GPT design, gold skin) and its logic. */
export class BelotFactory extends GameFactory<BelotConfig, BelotComponents, BelotLogic> {
    /** Belot is made for the gold skin: it needs the skin's pictures plus its own. */
    protected readonly assetRoles = [...GoldSkin.roles, ...GoldSkin.wideRoles, 'cardBack', 'title', 'menuButton', 'suitClubs', 'suitDiamonds', 'suitHearts', 'suitSpades'];
    protected readonly optionalAssetRoles = [...DECK.map(cardFaceRole), BACKGROUND];
    private readonly gold = new GoldSkin((role) => this.asset(role));

    createLogic(): BelotLogic {
        return new BelotLogic();
    }

    createComponents(): BelotComponents {
        return {
            backdrop: this.create(Backdrop, this.gold.cardBackdrop(this.optionalAsset(BACKGROUND), true)),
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

    /** The menu and the questions of a table. */
    dialog(settings: GoldDialog): Modal {
        return this.create(Modal, this.gold.modal(settings));
    }

    // ---------------------------------------------------------------- one method per kind of part

    get cardAssets(): Partial<PlayingCardAssets> {
        return { ...this.config.cards, style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    private createScore(): TeamScore {
        const { us, them, rounds, current } = this.config.texts;
        return this.create(TeamScore, {
            width: 120,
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
                size: PORTRAITS[seat].size, backWidth: 60, cardBack: this.asset('cardBack'),
                image: this.gold.avatar(PORTRAITS[seat].avatar),
                texts: { name: this.config.names[seat] },
                // your own portrait has no name plate (Martin's design comment)
                showLabel: seat !== 'south',
                labelWidth: this.host.look.glass ? 76 : 88,
                labelHeight: 24,
                bubbleSide: PORTRAITS[seat].bubbleSide,
                textColor: this.gold.cream,
                assets: { label: this.gold.namePlate(), glow: this.gold.glow },
            });
        return { south: portrait('south'), east: portrait('east'), north: portrait('north'), west: portrait('west') };
    }

    private createHand(): Hand {
        return this.create(Hand, {
            maxWidth: 390,
            cardWidth: 60,
            // the table layout's bigger fan stops above the south portrait
            fanLimit: 70,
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
            maxWidth: 4 * (this.host.look.glass ? 64 : 46) + 3 * 10,
            buttonHeight: this.host.look.glass ? 58 : 46,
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
            maxWidth: this.host.look.glass ? 392 : 384,
            buttonHeight: this.host.look.glass ? 46 : 42,
            gap: 8,
            font: 'serif',
            fontSize: this.host.look.glass ? 20 : 17,
            actions: [
                { id: 'PASS', label: b.pass, assets: dark },
                { id: 'NT', label: b.noTrumps, assets: dark },
                { id: 'AT', label: b.allTrumps, share: this.host.look.glass ? 1.16 : 1, assets: gold },
                { id: 'DOUBLE', label: b.double, assets: dark },
                { id: 'REDOUBLE', label: b.redouble, assets: dark },
                { id: 'NEXT_HAND', label: b.nextHand, assets: gold },
                { id: 'NEW_MATCH', label: b.newMatch, assets: gold },
            ],
            visible: [],
        });
    }
}
