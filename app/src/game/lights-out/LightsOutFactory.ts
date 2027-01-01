import { ActionBar, CellGrid, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { LightsOutLogic } from './LightsOutLogic';
import type { LightsOutConfig } from './config';
import { LEVELS } from './rules';

export interface LightsOutComponents extends PuzzleScreen {
    grid: CellGrid;
    moves: TextPlate;
    fewest: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'lightsOutTitle';
const BACKGROUND = GameFactory.backgroundRole('lights-out');

/** Creates the „Изгаси светлините“ screen in the gold skin: the lamps as raised squares, the counters, the tools. */
export class LightsOutFactory extends PuzzleFactory<LightsOutConfig, LightsOutComponents, LightsOutLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'lightsOutLamp', 'lightsOutDark', 'lightsOutFrame', TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): LightsOutLogic {
        return new LightsOutLogic();
    }

    createComponents(): LightsOutComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const size = (LEVELS[this.config.level] ?? LEVELS.easy).size;
        const grid = this.create(CellGrid, {
            rows: size,
            cols: size,
            cell: this.config.cells[this.config.level] ?? 64,
            padding: 30,
            frame: { edge: 49, border: 30 },
            lines: false,
            assets: { frameImage: this.optionalAsset('lightsOutFrame'), lightsOutLampImage: this.optionalAsset('lightsOutLamp'), lightsOutDarkImage: this.optionalAsset('lightsOutDark'), litColour: this.config.colors.on,  frame: 0x0f1a20, frameEdge: 0xc9a24b, background: 0x0f1a20, raisedShade: 0x05090c, raisedLight: 0xffffff, selected: 0xfff2c4 },
        });
        const moves = kit.plate('', 150);
        const fewest = kit.plate('', 190);
        const status = kit.line('', 360, 26);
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
            backdrop, title, menu, banner, grid, moves, fewest, status, tools,
            plates: [moves, fewest],
            message: status,
            body: [grid, tools],
            all: [backdrop, title, menu, moves, fewest, grid, status, tools, banner],
        };
    }
}
