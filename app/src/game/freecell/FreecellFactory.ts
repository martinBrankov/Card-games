import { ActionBar, SolitaireTable, TextPlate, deckCards } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { cardFaceRole } from '../base/GameHost';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FreecellLogic } from './FreecellLogic';
import type { FreecellConfig } from './config';

/** The table's size and its card, px (eight columns across the 400 px frame). */
export const FREECELL_TABLE = { width: 392, height: 580, cardWidth: 45, gap: 4.5 };

export interface FreecellComponents extends PuzzleScreen {
    table: SolitaireTable;
    deal: TextPlate;
    moves: TextPlate;
    time: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const DECK = deckCards('full');
/** The picture of an empty place (shared by the patience games), the title, the themed background. */
const SLOT = 'solitaireSlot';
const TITLE = 'freecellTitle';
const BACKGROUND = GameFactory.backgroundRole('freecell');

/** Creates the „Свободна клетка“ screen in the gold skin: the table, the deal's number / moves / time, the hint line and ↶ ВЪРНИ · ПОДСКАЗКА · ОТНАЧАЛО. */
export class FreecellFactory extends PuzzleFactory<FreecellConfig, FreecellComponents, FreecellLogic> {
    protected override readonly assetRoles = [...PUZZLE_ROLES, 'cardBack'];
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DECK.map(cardFaceRole), SLOT, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): FreecellLogic {
        return new FreecellLogic();
    }

    createComponents(): FreecellComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(SolitaireTable, {
            width: FREECELL_TABLE.width,
            height: FREECELL_TABLE.height,
            cardWidth: FREECELL_TABLE.cardWidth,
            step: { hidden: 8, shown: 21, right: 16 },
            assets: { cards: { back: this.asset('cardBack'), faces: this.cardFaces(DECK) }, slot: this.optionalAsset(SLOT) },
        });
        const deal = kit.plate('', 130);
        const moves = kit.plate('', 116);
        const time = kit.plate('', 116);
        const hint = kit.line('', 370, 24).asHint();
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'HINT', label: t.hintButton },
                { id: 'RESTART', label: t.restart, gold: true },
            ],
            { maxWidth: 370, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, deal, moves, time, hint, tools,
            plates: [deal, moves, time],
            message: hint,
            body: [table, tools],
            all: [backdrop, title, menu, deal, moves, time, table, hint, tools, banner],
        };
    }
}
