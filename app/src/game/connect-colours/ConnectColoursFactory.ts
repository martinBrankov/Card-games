import { ActionBar, LineBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ConnectColoursLogic } from './ConnectColoursLogic';
import type { ConnectColoursConfig } from './config';
import { LEVELS } from './rules';

export interface ConnectColoursComponents extends PuzzleScreen {
    board: LineBoard;
    joined: TextPlate;
    filled: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'connectColoursTitle';
const BACKGROUND = GameFactory.backgroundRole('connect-colours');

/** Creates the „Свържи цветовете“ screen in the gold skin: the board of dots, the counters and the tools. */
export class ConnectColoursFactory extends PuzzleFactory<ConnectColoursConfig, ConnectColoursComponents, ConnectColoursLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'bubblesOrb', TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): ConnectColoursLogic {
        return new ConnectColoursLogic();
    }

    createComponents(): ConnectColoursComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(LineBoard, { assets: { bubblesOrbImage: this.optionalAsset('bubblesOrb') }, size: (LEVELS[this.config.level] ?? LEVELS.easy).size, side: 370 });
        const joined = kit.plate('', 170);
        const filled = kit.plate('', 190);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'CLEAR', label: t.clear },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 360, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, joined, filled, status, tools,
            plates: [joined, filled],
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, joined, filled, board, status, tools, banner],
        };
    }
}
