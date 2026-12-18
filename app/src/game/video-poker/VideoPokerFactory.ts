import { ActionBar, Hand, Modal, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, fillHeight, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { VideoPokerLogic } from './VideoPokerLogic';
import type { VideoPokerConfig } from './config';

export interface VideoPokerComponents extends PuzzleScreen {
    paytable: TextPlate;
    hand: Hand;
    result: TextPlate;
    bank: TextPlate;
    win: TextPlate;
    bets: ActionBar;
    deals: ActionBar;
}

const DECK = deckCards('full');
const TITLE = 'videoPokerTitle';
const BACKGROUND = GameFactory.backgroundRole('video-poker');
/** The pay table: its own size, and how tall it may grow on a tall phone (its lines grow with it). */
const PAYTABLE = { width: 340, height: 196, most: 290 };

/** Creates the „Видео покер“ screen in the gold skin: the pay table, five cards, the result, the bet and the deal / draw button. */
export class VideoPokerFactory extends GameFactory<VideoPokerConfig, VideoPokerComponents, VideoPokerLogic> {
    protected readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): VideoPokerLogic {
        return new VideoPokerLogic();
    }

    createComponents(): VideoPokerComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const paytable = this.create(TextPlate, { width: PAYTABLE.width, height: PAYTABLE.height, multiline: true, wrap: true, padding: 9, fontScale: 0.073, color: kit.gold.cream, texts: { text: '' }, assets: { background: kit.gold.plate(), icon: null } });
        const hand = this.create(Hand, { maxWidth: 380, cardWidth: 74, fan: 0, arc: 0, spread: 0.98, selectMode: 'multi', reorder: false, playDistance: 0, assets: { style: 'classic', back: this.asset('cardBack'), faces: this.cardFaces(DECK) } });
        const result = kit.line('', 370, 26).asHint(t.start);
        const bank = kit.plate('', 170);
        const win = kit.plate('', 170);
        const bets = kit.bar(
            [
                { id: 'BET_DOWN', label: '−' },
                { id: 'BET', label: `${t.bet} 10` },
                { id: 'BET_UP', label: '+' },
            ],
            { maxWidth: 300, height: 42, fontSize: 16 },
        );
        const deals = kit.bar(
            [
                { id: 'DEAL', label: t.deal, gold: true },
                { id: 'REFILL', label: t.refill, gold: true },
            ],
            { maxWidth: 300, height: 52, fontSize: 19 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, paytable, hand, result, bank, win, bets, deals,
            plates: [bank, win],
            body: [paytable, hand, result, bets, deals],
            fitBoard: (aspect) => paytable.commands.emit('setHeight', aspect === null ? PAYTABLE.height : fillHeight(aspect, PAYTABLE.width, PAYTABLE.height, PAYTABLE.most)),
            all: [backdrop, title, menu, bank, win, paytable, hand, result, bets, deals, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
