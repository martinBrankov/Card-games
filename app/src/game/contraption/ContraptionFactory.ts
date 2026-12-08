import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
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
    scene: 'contraptionScene',
    ball: 'contraptionBall',
    basket: 'contraptionBasket',
    pipe: 'contraptionPipe',
    wall: 'contraptionWall',
    plank: 'contraptionPlank',
    spring: 'contraptionSpring',
    fan: 'contraptionFan',
    tray: 'contraptionTray',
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
        const field = this.create(PhysicsField, { width: SHOP.width, height: SHOP.height, radius: 16, assets: { background: this.art('scene'), color: 0xd8c8a8, edge: 0xc9a24b } });
        const level = kit.plate('', 210);
        const parts = kit.plate('', 150);
        const hint = kit.line(t.hint, 360, 22);
        const tools = kit.bar([{ id: 'START', label: t.start, gold: true }, { id: 'RESET', label: t.reset }, { id: 'NEXT', label: t.next, gold: true }], { maxWidth: 340, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, level, parts, hint, tools,
            plates: [level, parts],
            body: [field, hint, tools],
            all: [backdrop, title, menu, level, parts, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
