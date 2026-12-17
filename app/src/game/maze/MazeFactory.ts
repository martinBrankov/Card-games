import { ActionBar, MazeBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { MazeLogic } from './MazeLogic';
import type { MazeConfig } from './config';
import { HEROES } from './rules';

export interface MazeComponents extends PuzzleScreen {
    maze: MazeBoard;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const TITLE = 'mazeTitle';
const BACKGROUND = GameFactory.backgroundRole('maze');

/** Creates the „Лабиринт“ screen in the gold skin: the garden maze, the stars won, the line and a new-maze button. The animals are Двойки's, the goal the kids' star. */
export class MazeFactory extends GameFactory<MazeConfig, MazeComponents, MazeLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...HEROES, KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The pictures of an animal and of the goal (asset aliases) or null. */
    pictures(hero: number): { hero: string | null; goal: string | null } {
        return { hero: this.optionalAsset(HEROES[hero]), goal: this.optionalAsset(KIDS_STAR) };
    }

    createLogic(): MazeLogic {
        return new MazeLogic();
    }

    createComponents(): MazeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const maze = this.create(MazeBoard, { width: 360, height: 430 });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 260, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, maze, stars, hint, tools,
            plates: [stars],
            body: [maze, hint, tools],
            all: [backdrop, title, menu, stars, maze, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
