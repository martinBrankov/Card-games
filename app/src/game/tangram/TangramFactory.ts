import { ActionBar, TangramBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { TangramLogic } from './TangramLogic';
import type { TangramConfig } from './config';
import { COLS, ROWS } from './rules';

export interface TangramComponents extends PuzzleScreen {
    board: TangramBoard;
    time: TextPlate;
    solved: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'tangramTitle';
const BACKGROUND = GameFactory.backgroundRole('tangram');

/** Creates the „Танграм“ screen in the gold skin: the board (figure + pieces), the counters and the tools. */
export class TangramFactory extends PuzzleFactory<TangramConfig, TangramComponents, TangramLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): TangramLogic {
        return new TangramLogic();
    }

    createComponents(): TangramComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(TangramBoard, { cols: COLS, rows: ROWS, unit: 30 });
        const time = kit.plate('', 170);
        const solved = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'RESET', label: t.reset },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 360, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, time, solved, status, tools,
            plates: [time, solved],
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, time, solved, board, status, tools, banner],
        };
    }
}
