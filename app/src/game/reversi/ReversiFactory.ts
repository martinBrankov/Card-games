import { ActionBar, StoneBoard, type PlayerScore, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { GOLD } from '../skins/GoldSkin';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ReversiLogic } from './ReversiLogic';
import type { ReversiConfig } from './config';
import { SIZE } from './rules';

export interface ReversiComponents extends PuzzleScreen {
    board: StoneBoard;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures of the board and the discs in the `gold` pack (without them they are drawn). */
const REVERSI_ART: readonly string[] = ['reversiBoard', 'reversiDiscBlack', 'reversiDiscWhite', 'reversiDiscFlip'];
/** Where the 8 × 8 squares are in `reversiBoard`: the felt inside the walnut frame (measured on the 926 px picture). */
const REVERSI_FELT = { left: 0.0475, top: 0.0475, right: 0.0486, bottom: 0.0486 };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('reversi');

/** Creates the „Реверси“ screen in the gold skin: a green 8 × 8 board with discs, the counts and the turn. */
export class ReversiFactory extends PuzzleFactory<ReversiConfig, ReversiComponents, ReversiLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...REVERSI_ART, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): ReversiLogic {
        return new ReversiLogic();
    }

    createComponents(): ReversiComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['reversiBoard']);
        const board = this.create(StoneBoard, {
            size: SIZE,
            cell: art ? 43 : 44,
            mode: 'cells',
            // on the picture the squares fill its felt; the drawn board has a margin
            padding: art ? 0 : 12,
            inset: REVERSI_FELT,
            assets: {
                board: 0x1d6b45,
                boardEdge: 0xc9a24b,
                line: art ? 0x9c8344 : 0x0b2416,
                hint: art ? 0xf0c96e : 0x0b2416,
                last: 0xd9534f,
                win: 0xf0c96e,
                boardImage: this.asset('reversiBoard'),
                blackImage: this.asset('reversiDiscBlack'),
                whiteImage: this.asset('reversiDiscWhite'),
                flipImage: this.asset('reversiDiscFlip'),
            },
        });
        const [you, bot] = kit.players(t.you, t.bot);
        const status = kit.line('', 360, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, bot, status, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, you, bot, board, status, tools, banner],
        };
    }
}
