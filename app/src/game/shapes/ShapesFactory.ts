import { ActionBar, Modal, ShapeSorter, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ShapesLogic } from './ShapesLogic';
import type { ShapesConfig } from './config';
import { KINDS } from './rules';

export interface ShapesComponents extends PuzzleScreen {
    sorter: ShapeSorter;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** Each shape's colour (the drawn pieces and the hint in the holes). */
const COLORS: Record<(typeof KINDS)[number], number> = { circle: 0xe53935, square: 0x1e88e5, triangle: 0x43a047, star: 0xfdd835, heart: 0xec407a, hexagon: 0xfb8c00 };
/** The pieces (`gold/games/shapes/<kind>`) and the board. */
export const SHAPES_ROLES: Record<string, string> = Object.fromEntries(KINDS.map((k) => [k, `shapes${k[0].toUpperCase()}${k.slice(1)}`]));
const BOARD = 'shapesBoard';
const TITLE = 'shapesTitle';
const BACKGROUND = GameFactory.backgroundRole('shapes');

/** Creates the „Форми“ screen in the gold skin: the board with holes and the tray, the stars won and a new-board button. */
export class ShapesFactory extends GameFactory<ShapesConfig, ShapesComponents, ShapesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(SHAPES_ROLES), BOARD, KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ShapesLogic {
        return new ShapesLogic();
    }

    createComponents(): ShapesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const kinds = Object.fromEntries(KINDS.map((k) => [k, { color: COLORS[k], image: this.optionalAsset(SHAPES_ROLES[k]) }]));
        const sorter = this.create(ShapeSorter, { width: 360, boardHeight: 250, trayHeight: 200, piece: 84, assets: { kinds, boardImage: this.optionalAsset(BOARD) } });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, sorter, stars, hint, tools,
            plates: [stars],
            body: [sorter, hint, tools],
            all: [backdrop, title, menu, stars, sorter, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
