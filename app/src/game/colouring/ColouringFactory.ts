import { ActionBar, ColouringBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ColouringLogic } from './ColouringLogic';
import type { ColouringConfig } from './config';
import { PALETTE } from './rules';

export interface ColouringComponents extends PuzzleScreen {
    book: ColouringBoard;
    stars: TextPlate;
    tools: ActionBar;
}

const PAPER = 'colouringPaper';
const TITLE = 'colouringTitle';
const BACKGROUND = GameFactory.backgroundRole('colouring');

/** Creates the „Оцветяване“ screen in the gold skin: the page with the paints, the stars won and the tools. */
export class ColouringFactory extends PuzzleFactory<ColouringConfig, ColouringComponents, ColouringLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, PAPER, KIDS_STAR, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): ColouringLogic {
        return new ColouringLogic();
    }

    createComponents(): ColouringComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const book = this.create(ColouringBoard, { width: 360, paperHeight: 340, paintsHeight: 140, palette: PALETTE, assets: { colouringPaperImage: this.optionalAsset(PAPER) } });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'SKIP', label: t.skip, gold: true },
            ],
            { maxWidth: 340, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, book, stars, tools,
            plates: [stars],
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            body: [book, tools],
            all: [backdrop, title, menu, stars, book, tools, banner],
        };
    }
}
