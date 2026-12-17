import { ActionBar, ColouringBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ColouringLogic } from './ColouringLogic';
import type { ColouringConfig } from './config';
import { PALETTE } from './rules';

export interface ColouringComponents extends PuzzleScreen {
    book: ColouringBoard;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const PAPER = 'colouringPaper';
const TITLE = 'colouringTitle';
const BACKGROUND = GameFactory.backgroundRole('colouring');

/** Creates the „Оцветяване“ screen in the gold skin: the page with the paints, the stars won, the line and the tools. */
export class ColouringFactory extends GameFactory<ColouringConfig, ColouringComponents, ColouringLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, PAPER, KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ColouringLogic {
        return new ColouringLogic();
    }

    createComponents(): ColouringComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const book = this.create(ColouringBoard, { width: 360, paperHeight: 340, paintsHeight: 140, palette: PALETTE, assets: { colouringPaperImage: this.optionalAsset(PAPER) } });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hint, 340, 22).asHint();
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
            restartButton: kit.restartButton(this.config.texts.menu.newGame),
            backdrop, title, menu, banner, book, stars, hint, tools,
            plates: [stars],
            body: [book, hint, tools],
            all: [backdrop, title, menu, stars, book, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
