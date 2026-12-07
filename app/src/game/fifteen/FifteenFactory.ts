import { ActionBar, Modal, SlidingBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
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
export class FifteenFactory extends GameFactory<FifteenConfig, FifteenComponents, FifteenLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...FIFTEEN_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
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

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
