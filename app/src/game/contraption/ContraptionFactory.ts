import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { BUILD_BLEED, BUILD_ZOOM } from '../build-kit/dressing';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ContraptionLogic } from './ContraptionLogic';
import type { ContraptionConfig } from './config';
import { SHOP } from './levels';

export interface ContraptionComponents extends PuzzleScreen {
    field: PhysicsField;
    level: TextPlate;
    parts: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The pictures of „Верижна машина“ in the gold pack (`gold/games/contraption/…`; without them: drawn). */
export const CONTRAPTION_ART = {
    ball: 'contraptionBall',
    basket: 'contraptionBasket',
    /** The basket's front wall alone, drawn over the ball so that it falls in, not past (cut from `basket`). */
    basketFront: 'contraptionBasketFront',
    pipe: 'contraptionPipe',
    wall: 'contraptionWall',
    plank: 'contraptionPlank',
    spring: 'contraptionSpring',
    fan: 'contraptionFan',
    tray: 'contraptionTray',
    /** The front edge of the workbench over the box of parts (without it: none). */
    trayTop: 'contraptionTrayTop',
} as const;

const TITLE = 'contraptionTitle';
const BACKGROUND = GameFactory.backgroundRole('contraption');

/** Creates the „Верижна машина“ screen in the gold skin: the workshop with the box of parts (a physics field), puzzle and parts plates, the hint, start / again / next. */
export class ContraptionFactory extends GameFactory<ContraptionConfig, ContraptionComponents, ContraptionLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(CONTRAPTION_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof CONTRAPTION_ART): string | null {
        return this.optionalAsset(CONTRAPTION_ART[key]);
    }

    createLogic(): ContraptionLogic {
        return new ContraptionLogic();
    }

    createComponents(): ContraptionComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: SHOP.width, height: SHOP.height, surface: false, bleed: BUILD_BLEED, zoom: BUILD_ZOOM });
        const level = kit.plate('', 210);
        const parts = kit.plate('', 150);
        const hint = kit.line(t.hint, 360, 22).asHint();
        const tools = kit.bar([{ id: 'TURN', label: t.turn }, { id: 'START', label: t.start, gold: true }, { id: 'RESET', label: t.reset }, { id: 'NEXT', label: t.next, gold: true }], { maxWidth: 340, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, level, parts, hint, tools,
            plates: [level, parts],
            message: hint,
            body: [field, tools],
            all: [backdrop, title, menu, level, parts, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
