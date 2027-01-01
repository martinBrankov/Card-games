import { ActionBar, IslandBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { IslandsLogic } from './IslandsLogic';
import type { IslandsConfig } from './config';
import { LEVELS } from './rules';

export interface IslandsComponents extends PuzzleScreen {
    board: IslandBoard;
    done: TextPlate;
    time: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'islandsTitle';
const BACKGROUND = GameFactory.backgroundRole('islands');

/** Creates the „Мостове между острови“ screen in the gold skin: the sea of islands, the counters and the tools. */
export class IslandsFactory extends PuzzleFactory<IslandsConfig, IslandsComponents, IslandsLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'islandsIsland', 'islandsBridge', 'islandsLagoon', TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): IslandsLogic {
        return new IslandsLogic();
    }

    createComponents(): IslandsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(IslandBoard, { padding: 14, assets: { islandsIslandImage: this.optionalAsset('islandsIsland'), bridgeImage: this.optionalAsset('islandsBridge'), lagoonImage: this.optionalAsset('islandsLagoon') }, size: (LEVELS[this.config.level] ?? LEVELS.easy).size, side: 370 });
        const done = kit.plate('', 170);
        const time = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'RESET', label: t.reset },
                { id: 'HINT', label: t.hint },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 376, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, done, time, status, tools,
            plates: [done, time],
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, done, time, board, status, tools, banner],
        };
    }
}
