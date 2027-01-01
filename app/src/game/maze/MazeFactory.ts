import { ActionBar, MazeBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { MazeLogic } from './MazeLogic';
import type { MazeConfig } from './config';
import { HEROES } from './rules';

export interface MazeComponents extends PuzzleScreen {
    maze: MazeBoard;
    stars: TextPlate;
    tools: ActionBar;
}

const TITLE = 'mazeTitle';
const BACKGROUND = GameFactory.backgroundRole('maze');

/** Creates the „Лабиринт“ screen in the gold skin: the garden maze, the stars won and a new-maze button. The animals are Двойки's, the goal the kids' star. */
export class MazeFactory extends PuzzleFactory<MazeConfig, MazeComponents, MazeLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...HEROES, KIDS_STAR, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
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
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 260, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, maze, stars, tools,
            plates: [stars],
            body: [maze, tools],
            all: [backdrop, title, menu, stars, maze, tools, banner],
        };
    }
}
