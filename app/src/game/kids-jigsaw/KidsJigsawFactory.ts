import { ActionBar, JigsawTable, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { KidsJigsawLogic } from './KidsJigsawLogic';
import type { KidsJigsawConfig } from './config';
import { PICTURES, pictureRole } from './rules';

export interface KidsJigsawComponents extends PuzzleScreen {
    table: JigsawTable;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const TITLE = 'kidsJigsawTitle';
const BACKGROUND = GameFactory.backgroundRole('kids-jigsaw');

/** Creates the „Пъзел от 4–9 парчета“ screen in the gold skin: the table of Пъзел с парчета (frame + tray), the stars won, the line and a new-picture button. */
export class KidsJigsawFactory extends GameFactory<KidsJigsawConfig, KidsJigsawComponents, KidsJigsawLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Array.from({ length: PICTURES }, (_, i) => pictureRole(i)), KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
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
        const hint = kit.line(t.hint, 340, 22).asHint();
        const tools = kit.bar([{ id: 'SKIP', label: t.skip, gold: true }], { maxWidth: 260, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            restartButton: kit.restartButton(this.config.texts.menu.newGame),
            backdrop, title, menu, banner, table, stars, hint, tools,
            plates: [stars],
            body: [table, hint, tools],
            all: [backdrop, title, menu, stars, table, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
