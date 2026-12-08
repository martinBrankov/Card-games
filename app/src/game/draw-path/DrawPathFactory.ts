import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { BuildLogic } from '../build-kit/BuildLogic';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import type { DrawPathConfig } from './config';
import { PAGE } from './levels';

export interface DrawPathComponents extends PuzzleScreen {
    field: PhysicsField;
    level: TextPlate;
    ink: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The pictures of „Начертай пътя“ in the gold pack (`gold/games/draw-path/…`; without them: drawn). */
export const DRAW_PATH_ART = {
    scene: 'drawPathScene',
    ball: 'drawPathBall',
    cup: 'drawPathCup',
    wall: 'drawPathWall',
    spikes: 'drawPathSpikes',
} as const;

const TITLE = 'drawPathTitle';
const BACKGROUND = GameFactory.backgroundRole('draw-path');

/**
 * Creates the „Начертай пътя“ screen in the gold skin: the page (a physics field), page and ink plates,
 * the hint, the tools (undo, clear, go, retry, next). Its logic is the building games' (`BuildLogic`):
 * the ink is the budget, letting the ball go is the test.
 */
export class DrawPathFactory extends GameFactory<DrawPathConfig, DrawPathComponents, BuildLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(DRAW_PATH_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof DRAW_PATH_ART): string | null {
        return this.optionalAsset(DRAW_PATH_ART[key]);
    }

    createLogic(): BuildLogic {
        return new BuildLogic();
    }

    createComponents(): DrawPathComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: PAGE.width, height: PAGE.height, radius: 16, assets: { background: this.art('scene'), color: 0xf2ead8, edge: 0xc9a24b } });
        const level = kit.plate('', 196);
        const ink = kit.plate('', 164);
        const hint = kit.line(t.hint, 360, 22);
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'CLEAR', label: t.clear },
                { id: 'GO', label: t.go, gold: true },
                { id: 'RETRY', label: t.retry },
                { id: 'NEXT', label: t.next, gold: true },
            ],
            { maxWidth: 360, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, level, ink, hint, tools,
            plates: [level, ink],
            body: [field, hint, tools],
            all: [backdrop, title, menu, level, ink, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
