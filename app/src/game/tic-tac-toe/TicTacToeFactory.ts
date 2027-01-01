import { ActionBar, StoneBoard, type PlayerScore, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { TicTacToeLogic } from './TicTacToeLogic';
import type { TicTacToeConfig } from './config';
import { SIZE } from './rules';

export interface TicTacToeComponents extends PuzzleScreen {
    board: StoneBoard;
    you: PlayerScore;
    bot: PlayerScore;
    draws: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Pictures of the gold pack: the two marks (as the board's stones; without them: drawn discs) and the title. */
const MARKS = { x: 'ticTacToeX', o: 'ticTacToeO' } as const;
const TITLE = 'ticTacToeTitle';
const BACKGROUND = GameFactory.backgroundRole('tic-tac-toe');

/** Creates the „Морски шах“ screen in the gold skin: a 3 × 3 board on green felt with gold lines, the score and the turn. */
export class TicTacToeFactory extends PuzzleFactory<TicTacToeConfig, TicTacToeComponents, TicTacToeLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(MARKS), TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): TicTacToeLogic {
        return new TicTacToeLogic();
    }

    createComponents(): TicTacToeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(StoneBoard, {
            size: SIZE,
            cell: 104,
            mode: 'cells',
            padding: 12,
            shadow: false,
            assets: {
                board: 0x0d2a1c,
                boardEdge: 0xc9a24b,
                line: 0xc9a24b,
                win: 0xf0c96e,
                blackImage: this.optionalAsset(MARKS.x),
                whiteImage: this.optionalAsset(MARKS.o),
            },
        });
        const [you, bot] = kit.players(t.you, t.bot, true, 'right');
        const draws = kit.betweenPlayers();
        const status = kit.line('', 360, 28);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 17 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, draws, bot, status, tools,
            plates: [],
            players: [you, draws, bot],
            maximizeBoard: true,
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, you, draws, bot, board, status, tools, banner],
        };
    }
}
