import { ActionBar, JigsawTable, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { KidsJigsawLogic } from './KidsJigsawLogic';
import type { KidsJigsawConfig } from './config';
import { PICTURES, pictureRole } from './rules';

export interface KidsJigsawComponents extends PuzzleScreen {
    table: JigsawTable;
    stars: TextPlate;
    tools: ActionBar;
}

const TITLE = 'kidsJigsawTitle';
const BACKGROUND = GameFactory.backgroundRole('kids-jigsaw');

/** Creates the „Пъзел от 4–9 парчета“ screen in the gold skin: the table of Пъзел с парчета (frame + tray), the stars won and a new-game button. */
export class KidsJigsawFactory extends PuzzleFactory<KidsJigsawConfig, KidsJigsawComponents, KidsJigsawLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Array.from({ length: PICTURES }, (_, i) => pictureRole(i)), KIDS_STAR, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    /** The asset alias of picture `index` (null when the pack has none). */
    picture(index: number): string | null {
        return this.optionalAsset(pictureRole(index));
    }

    createLogic(): KidsJigsawLogic {
        return new KidsJigsawLogic();
    }

    createComponents(): KidsJigsawComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const table = this.create(JigsawTable, { width: 360, boardSize: 300, trayHeight: 190 });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const tools = kit.replayButton(t.menu.newGame);
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, table, stars, tools,
            plates: [stars],
            body: [table, tools],
            all: [backdrop, title, menu, stars, table, tools, banner],
        };
    }
}
