import { ActionBar, StoneBoard, type PlayerScore, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { GoLogic } from './GoLogic';
import type { GoConfig } from './config';
import { SIZE } from './rules';

export interface GoComponents extends PuzzleScreen {
    board: StoneBoard;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures of the board and the stones in the `gold` pack (without them they are drawn). Пет в редица uses the stones too. */
const GO_ART: readonly string[] = ['goBoard', 'goStoneBlack', 'goStoneWhite'];

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('go');

/** Creates the „Го“ screen in the gold skin: a wooden 9 × 9 board with star points, the captures, pass / new game. */
export class GoFactory extends PuzzleFactory<GoConfig, GoComponents, GoLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...GO_ART, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): GoLogic {
        return new GoLogic();
    }

    createComponents(): GoComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(StoneBoard, {
            size: SIZE,
            cell: 40,
            mode: 'points',
            padding: 24,
            stars: [20, 24, 40, 56, 60],
            assets: { boardImage: this.asset('goBoard'), blackImage: this.asset('goStoneBlack'), whiteImage: this.asset('goStoneWhite') },
        });
        const [you, bot] = kit.players(t.you, t.bot);
        const status = kit.line('', 360, 26);
        const tools = kit.bar(
            [
                { id: 'PASS', label: t.pass },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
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
