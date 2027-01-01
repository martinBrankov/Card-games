import { ActionBar, BlockGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BlockPuzzleLogic } from './BlockPuzzleLogic';
import type { BlockPuzzleConfig } from './config';
import { SIZE } from './rules';

export interface BlockPuzzleComponents extends PuzzleScreen {
    grid: BlockGrid;
    score: TextPlate;
    best: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'blockPuzzleTitle';
const BACKGROUND = GameFactory.backgroundRole('block-puzzle');

/** Creates the „Блоков пъзел 10 × 10“ screen in the gold skin: the board with its tray, the counters and the tools. */
export class BlockPuzzleFactory extends GameFactory<BlockPuzzleConfig, BlockPuzzleComponents, BlockPuzzleLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'fallingBlocksGem', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): BlockPuzzleLogic {
        return new BlockPuzzleLogic();
    }

    createComponents(): BlockPuzzleComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const grid = this.create(BlockGrid, { assets: { fallingBlocksGemImage: this.optionalAsset('fallingBlocksGem') }, size: SIZE, cell: 34, trayHeight: 110 });
        const score = kit.plate('', 170);
        const best = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, score, best, status, tools,
            plates: [score, best],
            message: status,
            body: [grid, tools],
            all: [backdrop, title, menu, score, best, grid, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
