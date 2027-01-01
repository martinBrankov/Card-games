import { ActionBar, SlidingBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FifteenLogic } from './FifteenLogic';
import type { FifteenConfig } from './config';
import { SIZES } from './rules';

export interface FifteenComponents extends PuzzleScreen {
    board: SlidingBoard;
    moves: TextPlate;
    time: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the tray and the tiles (without them: drawn). */
const FIFTEEN_ART: readonly string[] = ['fifteenTray', 'fifteenTile', 'fifteenTileHome'];
/** Where the tiles go in `fifteenTray`: just inside its dark floor (the walnut rim is 70 px of 904). */
const TRAY_FLOOR = { left: 0.084, top: 0.084, right: 0.084, bottom: 0.084 };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('fifteen');

/** Creates the „Пъзел 15“ screen in the gold skin: the board of sliding tiles and a new-game button. */
export class FifteenFactory extends PuzzleFactory<FifteenConfig, FifteenComponents, FifteenLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...FIFTEEN_ART, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): FifteenLogic {
        return new FifteenLogic();
    }

    createComponents(): FifteenComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const size = SIZES[this.config.level] ?? 4;
        const board = this.create(SlidingBoard, {
            size,
            tile: this.config.tiles[size] ?? 75,
            inset: TRAY_FLOOR,
            assets: { trayImage: this.asset('fifteenTray'), tileImage: this.asset('fifteenTile'), homeImage: this.asset('fifteenTileHome') },
        });
        const moves = kit.plate('', 150);
        const time = kit.plate('', 150);
        const tools = kit.bar([{ id: 'NEW', label: t.menu.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, moves, time, tools,
            plates: [moves, time],
            body: [board, tools],
            all: [backdrop, title, menu, moves, time, board, tools, banner],
        };
    }
}
