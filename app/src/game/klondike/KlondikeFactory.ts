import { ActionBar, Modal, SolitaireTable, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { KlondikeLogic } from './KlondikeLogic';
import type { KlondikeConfig } from './config';

/** The table's size and its card, px (seven columns across the 400 px frame). */
export const KLONDIKE_TABLE = { width: 392, height: 560, cardWidth: 52, gap: 4 };

export interface KlondikeComponents extends PuzzleScreen {
    table: SolitaireTable;
    score: TextPlate;
    moves: TextPlate;
    time: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const DECK = deckCards('full');
/** The picture of an empty place (shared by the patience games), the title, the themed background. */
const SLOT = 'solitaireSlot';
const TITLE = 'klondikeTitle';
const BACKGROUND = GameFactory.backgroundRole('klondike');

/** Creates the „Клондайк“ screen in the gold skin: the table, points / moves / time, the hint line and ↶ ВЪРНИ · ПОДСКАЗКА · ДОВЪРШИ. */
export class KlondikeFactory extends GameFactory<KlondikeConfig, KlondikeComponents, KlondikeLogic> {
    protected readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), SLOT, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): KlondikeLogic {
        return new KlondikeLogic();
    }

    createComponents(): KlondikeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(SolitaireTable, {
            width: KLONDIKE_TABLE.width,
            height: KLONDIKE_TABLE.height,
            cardWidth: KLONDIKE_TABLE.cardWidth,
            step: { hidden: 8, shown: 23, right: 16 },
            assets: { cards: { back: this.asset('cardBack'), faces: this.cardFaces(DECK) }, slot: this.optionalAsset(SLOT) },
        });
        const score = kit.plate('', 120);
        const moves = kit.plate('', 120);
        const time = kit.plate('', 120);
        const hint = kit.line('', 370, 24).asHint();
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'HINT', label: t.hintButton },
                { id: 'FINISH', label: t.finish, gold: true },
            ],
            { maxWidth: 370, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, score, moves, time, hint, tools,
            plates: [score, moves, time],
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: hint,
            body: [table, tools],
            all: [backdrop, title, menu, score, moves, time, table, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
