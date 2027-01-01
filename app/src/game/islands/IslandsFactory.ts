import { ActionBar, IslandBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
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
export class IslandsFactory extends GameFactory<IslandsConfig, IslandsComponents, IslandsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'islandsIsland', 'islandsBridge', 'islandsLagoon', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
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

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
