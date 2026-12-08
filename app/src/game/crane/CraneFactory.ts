import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CraneLogic } from './CraneLogic';
import type { CraneConfig } from './config';
import { SITE } from './site';

export interface CraneComponents extends PuzzleScreen {
    field: PhysicsField;
    floors: TextPlate;
    lives: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The pictures of „Кран“ in the gold pack (`gold/games/crane/…`; without them: drawn). */
export const CRANE_ART = {
    scene: 'craneScene',
    block: 'craneBlock',
    foundation: 'craneFoundation',
    arm: 'craneArm',
    trolley: 'craneTrolley',
} as const;

const TITLE = 'craneTitle';
const BACKGROUND = GameFactory.backgroundRole('crane');

/** Creates the „Кран“ screen in the gold skin: the site (a physics field the view rises over), floors and lives plates, the hint, drop / retry. */
export class CraneFactory extends GameFactory<CraneConfig, CraneComponents, CraneLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(CRANE_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof CRANE_ART): string | null {
        return this.optionalAsset(CRANE_ART[key]);
    }

    createLogic(): CraneLogic {
        return new CraneLogic();
    }

    createComponents(): CraneComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: SITE.width, height: SITE.height, radius: 16, assets: { background: this.art('scene'), color: 0x9cc8e8, edge: 0xc9a24b } });
        const floors = kit.plate('', 210);
        const lives = kit.plate('', 150);
        const hint = kit.line(t.hint, 360, 22);
        const tools = kit.bar([{ id: 'DROP', label: t.drop, gold: true }, { id: 'RETRY', label: t.retry }], { maxWidth: 320, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, floors, lives, hint, tools,
            plates: [floors, lives],
            body: [field, hint, tools],
            all: [backdrop, title, menu, floors, lives, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
