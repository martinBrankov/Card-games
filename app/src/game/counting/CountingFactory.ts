import { ActionBar, CountingMat, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CountingLogic } from './CountingLogic';
import type { CountingConfig } from './config';
import { KINDS } from './rules';

export interface CountingComponents extends PuzzleScreen {
    mat: CountingMat;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const TITLE = 'countingTitle';
const BACKGROUND = GameFactory.backgroundRole('counting');

/** Creates the „Броене“ screen in the gold skin: the mat with the number tiles, the stars won, the line and a new-round button. The things are the pictures of Двойки, Балони and Форми. */
export class CountingFactory extends GameFactory<CountingConfig, CountingComponents, CountingLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...KINDS.map((k) => k.role), KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The picture of a kind (asset alias) or null. */
    picture(kind: number): string | null {
        return this.optionalAsset(KINDS[kind].role);
    }

    createLogic(): CountingLogic {
        return new CountingLogic();
    }

    createComponents(): CountingComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const mat = this.create(CountingMat, { width: 360, bandHeight: 46, matHeight: 300, tilesHeight: 116 });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.howMany, 340, 22).asHint(false);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, mat, stars, hint, tools,
            plates: [stars],
            body: [mat, hint, tools],
            all: [backdrop, title, menu, stars, mat, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
