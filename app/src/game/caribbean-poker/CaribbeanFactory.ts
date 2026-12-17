import { ActionBar, Hand, Modal, TextPlate, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CaribbeanLogic } from './CaribbeanLogic';
import type { CaribbeanConfig } from './config';

export interface CaribbeanComponents extends PuzzleScreen {
    dealerLine: TextPlate;
    dealerHand: Hand;
    playerHand: Hand;
    playerLine: TextPlate;
    result: TextPlate;
    bank: TextPlate;
    win: TextPlate;
    bets: ActionBar;
    actions: ActionBar;
}

const DECK = deckCards('full');
const TITLE = 'caribbeanPokerTitle';
const BACKGROUND = GameFactory.backgroundRole('caribbean-poker');

/** Creates the „Карибски покер“ screen in the gold skin: the dealer's and your five cards, the result, the ante and the raise / fold buttons. */
export class CaribbeanFactory extends GameFactory<CaribbeanConfig, CaribbeanComponents, CaribbeanLogic> {
    protected readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): CaribbeanLogic {
        return new CaribbeanLogic();
    }

    private get cards(): Partial<PlayingCardAssets> {
        return { style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    createComponents(): CaribbeanComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const hand = (cardWidth: number) => this.create(Hand, { maxWidth: 380, cardWidth, fan: 0, arc: 0, spread: 0.9, selectMode: 'none', reorder: false, playDistance: 0, assets: this.cards });
        const dealerLine = kit.line('', 360, 24);
        const dealerHand = hand(62);
        const playerHand = hand(72);
        const playerLine = kit.line('', 360, 24);
        const result = kit.line('', 370, 26).asHint(t.start);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.ante} 10` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const actions = kit.bar(
            [
                { id: 'DEAL', label: t.deal, gold: true },
                { id: 'RAISE', label: t.raise.replace('{n}', '20'), gold: true },
                { id: 'FOLD', label: t.fold },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 360, height: 52, fontSize: 17 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, dealerLine, dealerHand, playerHand, playerLine, result, bank, win, bets, actions,
            plates: [bank, win],
            body: [dealerLine, dealerHand, playerHand, playerLine, result, bets, actions],
            all: [backdrop, title, menu, bank, win, dealerLine, dealerHand, playerHand, playerLine, result, bets, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
