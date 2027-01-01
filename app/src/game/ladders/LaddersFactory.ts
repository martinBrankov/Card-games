import { ActionBar, Dice, LadderBoard, type PlayerScore, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { GOLD } from '../skins/GoldSkin';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { LaddersLogic } from './LaddersLogic';
import type { LaddersConfig } from './config';

export interface LaddersComponents extends PuzzleScreen {
    board: LadderBoard;
    dice: Dice;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the board with its ladders and snakes, and the two pawns. */
const LADDERS_ART: readonly string[] = ['laddersBoard', 'laddersPawnRed', 'laddersPawnBlue'];
/** Where the 10 × 10 squares are in `laddersBoard` (43 … 980 px of 1024 each way). */
const BOARD_SQUARES = { left: 0.042, top: 0.042, right: 0.043, bottom: 0.043 };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('ladders');

/**
 * Creates the „Змии и стълби“ screen in the gold skin: the board (the picture's ladders and snakes are
 * the ones in `LINKS`), a die over it, roll / new game.
 */
export class LaddersFactory extends PuzzleFactory<LaddersConfig, LaddersComponents, LaddersLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...LADDERS_ART, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): LaddersLogic {
        return new LaddersLogic();
    }

    createComponents(): LaddersComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['laddersBoard']);
        const board = this.create(LadderBoard, {
            cell: art ? 35 : 36,
            inset: BOARD_SQUARES,
            assets: { boardImage: this.asset('laddersBoard'), pawnImages: [this.asset('laddersPawnRed'), this.asset('laddersPawnBlue')] },
        });
        const dice = this.create(Dice, { size: 64, whiteResin: true });
        const [you, bot] = kit.players(t.you, t.bot);
        const status = kit.line('', 360, 26);
        const tools = kit.bar(
            [
                { id: 'ROLL', label: t.roll, gold: true },
                { id: 'NEW', label: t.newGame },
            ],
            { maxWidth: 320, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, dice, you, bot, status, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            message: status,
            body: [board, tools],
            overBoard: [dice],
            all: [backdrop, title, menu, you, bot, board, status, tools, dice, banner],
        };
    }
}
