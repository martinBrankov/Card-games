import { ActionBar, Modal, PhysicsField, TextPlate, type FieldBleed } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import type { Material } from './levels';
import { RANGE } from './range';
import { SlingshotLogic } from './SlingshotLogic';
import type { SlingshotConfig } from './config';

export interface SlingshotComponents extends PuzzleScreen {
    field: PhysicsField;
    level: TextPlate;
    stones: TextPlate;
    tools: ActionBar;
}

/** GPT pictures of „Прашка“ in the gold pack (`gold/games/slingshot/…`; without them: drawn). */
export const SLINGSHOT_ART = {
    /** The ground's grassy edge (a strip along its top) and the earth under it (repeats both ways). */
    ground: 'slingshotGround',
    earth: 'slingshotEarth',
    sling: 'slingshotSling',
    stone: 'slingshotStone',
    jar: 'slingshotJar',
    woodSquare: 'slingshotWoodSquare',
    woodPlank: 'slingshotWoodPlank',
    stoneSquare: 'slingshotStoneSquare',
    stonePlank: 'slingshotStonePlank',
    glassSquare: 'slingshotGlassSquare',
    glassPlank: 'slingshotGlassPlank',
} as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'slingshotTitle';
/**
 * The range is clear over the game's one background (Martin: „a background in the background – only one“): it
 * shows its ground on around itself, past the screen's sides and down behind the buttons, fading at its sides.
 */
export const SLINGSHOT_BLEED: FieldBleed = { x: 72, top: 16, bottom: 460, fade: 40 };
const BACKGROUND = GameFactory.backgroundRole('slingshot');

/** Creates the „Прашка“ screen in the gold skin: the range (physics field), level and stones plates, retry / next. */
export class SlingshotFactory extends GameFactory<SlingshotConfig, SlingshotComponents, SlingshotLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(SLINGSHOT_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof SLINGSHOT_ART): string | null {
        return this.optionalAsset(SLINGSHOT_ART[key]);
    }

    /** The picture of a block: a square or a plank (lying or standing) of its material. */
    block(material: Material, square: boolean): string | null {
        const key = `${material}${square ? 'Square' : 'Plank'}` as keyof typeof SLINGSHOT_ART;
        return this.art(key);
    }

    createLogic(): SlingshotLogic {
        return new SlingshotLogic();
    }

    createComponents(): SlingshotComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: RANGE.width, height: RANGE.height, surface: false, bleed: SLINGSHOT_BLEED });
        const level = kit.plate('', 196);
        const stones = kit.plate('', 160);
        const tools = kit.bar([{ id: 'RETRY', label: t.retry }, { id: 'NEXT', label: t.next, gold: true }], { maxWidth: 300, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, level, stones, tools,
            plates: [level, stones],
            body: [field, tools],
            all: [backdrop, title, menu, level, stones, field, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
