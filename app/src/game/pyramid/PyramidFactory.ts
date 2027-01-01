import { ActionBar, Modal, SolitaireTable, TextPlate, deckCards } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { PyramidLogic } from './PyramidLogic';
import type { PyramidConfig } from './config';

/** The table's size and its card, px (the pyramid's bottom row of seven across the 400 px frame). */
export const PYRAMID_TABLE = { width: 392, height: 420, cardWidth: 52, gap: 4 };

export interface PyramidComponents extends PuzzleScreen {
    table: SolitaireTable;
    left: TextPlate;
    stock: TextPlate;
    time: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const DECK = deckCards('full');
/** The picture of an empty place (shared by the patience games), the title, the themed background. */
const SLOT = 'solitaireSlot';
const TITLE = 'pyramidTitle';
const BACKGROUND = GameFactory.backgroundRole('pyramid');

/** Creates the „Пирамида“ screen in the gold skin: the table, cards left / the stock / time, the hint line and ↶ ВЪРНИ · ПОДСКАЗКА · ОБЪРНИ. */
export class PyramidFactory extends GameFactory<PyramidConfig, PyramidComponents, PyramidLogic> {
    protected readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), SLOT, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): PyramidLogic {
        return new PyramidLogic();
    }

    createComponents(): PyramidComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(SolitaireTable, {
            width: PYRAMID_TABLE.width,
            height: PYRAMID_TABLE.height,
            cardWidth: PYRAMID_TABLE.cardWidth,
            step: { hidden: 8, shown: 23, right: 16 },
            assets: { cards: { back: this.asset('cardBack'), faces: this.cardFaces(DECK) }, slot: this.optionalAsset(SLOT) },
        });
        const left = kit.plate('', 136);
        const stock = kit.plate('', 112);
        const time = kit.plate('', 116);
        const hint = kit.line('', 370, 24).asHint();
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'HINT', label: t.hintButton },
                { id: 'DRAW', label: t.draw, gold: true },
            ],
            { maxWidth: 370, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, left, stock, time, hint, tools,
            plates: [left, stock, time],
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: hint,
            body: [table, tools],
            all: [backdrop, title, menu, left, stock, time, table, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
