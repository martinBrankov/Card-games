import { ActionBar, Hand, Modal, TextPlate, deckCards, type PlayingCardAssets } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, fillWidth, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { HiLoLogic } from './HiLoLogic';
import type { HiLoConfig } from './config';

export interface HiLoComponents extends PuzzleScreen {
    /** The card up (a hand of one big card). */
    card: Hand;
    history: Hand;
    result: TextPlate;
    bank: TextPlate;
    pot: TextPlate;
    bets: ActionBar;
    /** ▲ higher · ▼ lower. */
    guesses: ActionBar;
    actions: ActionBar;
}

const DECK = deckCards('full');
const TITLE = 'hiLoTitle';
const BACKGROUND = GameFactory.backgroundRole('hi-lo');
/** The hand of the one big card: its own width, and the widest / narrowest it gets on a phone (narrower = shown bigger). */
const CARD = { width: 130, widest: 380, narrowest: 250 };

/** Creates the „По-висока / по-ниска“ screen in the gold skin: the card up, the run's cards, the result, the bet and the guess buttons. */
export class HiLoFactory extends GameFactory<HiLoConfig, HiLoComponents, HiLoLogic> {
    protected readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): HiLoLogic {
        return new HiLoLogic();
    }

    private get cards(): Partial<PlayingCardAssets> {
        return { style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) };
    }

    createComponents(): HiLoComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const card = this.create(Hand, { maxWidth: CARD.width, cardWidth: 124, fan: 0, arc: 0, selectMode: 'none', reorder: false, playDistance: 0, assets: this.cards });
        const history = this.create(Hand, { maxWidth: 360, cardWidth: 40, fan: 0, arc: 0, spread: 0.8, selectMode: 'none', reorder: false, playDistance: 0, assets: this.cards });
        const result = kit.line('', 370, 26).asHint(t.idle);
        const bank = kit.plate('', 170);
        const pot = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 10` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const guesses = kit.bar(
            [
                { id: 'HIGHER', label: t.higher.replace('{x}', '1'), gold: true },
                { id: 'LOWER', label: t.lower.replace('{x}', '1'), gold: true },
            ],
            { maxWidth: 380, height: 52, fontSize: 17 },
        );
        const actions = kit.bar(
            [
                { id: 'START', label: t.start, gold: true },
                { id: 'CASH', label: t.cash.replace('{n}', '0') },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 300, height: 48, fontSize: 17 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, card, history, result, bank, pot, bets, guesses, actions,
            plates: [bank, pot],
            body: [card, history, result, guesses, bets, actions],
            // the card grows into the height the rows leave (a narrower hand is scaled up more)
            fitBoard: (aspect) => card.commands.emit('setMaxWidth', aspect === null ? CARD.width : fillWidth(aspect, card.layoutHeight, CARD.widest, CARD.narrowest)),
            all: [backdrop, title, menu, bank, pot, card, history, result, guesses, bets, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
