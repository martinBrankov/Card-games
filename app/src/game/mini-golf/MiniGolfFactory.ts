import { Modal, PhysicsField, PowerMeter, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { COURSE } from './course';
import { MiniGolfLogic } from './MiniGolfLogic';
import type { MiniGolfConfig } from './config';

export interface MiniGolfComponents extends PuzzleScreen {
    field: PhysicsField;
    hole: TextPlate;
    strokes: TextPlate;
    /** How strong the putt is (the pull of the finger); the hint while no one pulls. */
    power: PowerMeter;
}

/** GPT pictures of „Мини голф“ in the gold pack (`gold/games/mini-golf/…`; without them: drawn). */
export const MINI_GOLF_ART = {
    grass: 'miniGolfGrass',
    sand: 'miniGolfSand',
    water: 'miniGolfWater',
    wall: 'miniGolfWall',
    hole: 'miniGolfHole',
    flag: 'miniGolfFlag',
    ball: 'miniGolfBall',
    tee: 'miniGolfTee',
    bumper: 'miniGolfBumper',
    windmill: 'miniGolfWindmill',
    arrow: 'miniGolfArrow',
} as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'miniGolfTitle';
const BACKGROUND = GameFactory.backgroundRole('mini-golf');

/** Creates the „Мини голф“ screen in the gold skin: the course (physics field), the hole and strokes plates and the power meter. */
export class MiniGolfFactory extends GameFactory<MiniGolfConfig, MiniGolfComponents, MiniGolfLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(MINI_GOLF_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof MINI_GOLF_ART): string | null {
        return this.optionalAsset(MINI_GOLF_ART[key]);
    }

    createLogic(): MiniGolfLogic {
        return new MiniGolfLogic();
    }

    createComponents(): MiniGolfComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: COURSE.width, height: COURSE.height, radius: 18, assets: { background: null, color: 0x1d3d22, edge: 0xc9a24b } });
        const hole = kit.plate('', 176);
        const strokes = kit.plate('', 176);
        const power = kit.meter(t.power, t.hint, 300);
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            restartButton: kit.restartButton(this.config.texts.menu.newGame),
            backdrop, title, menu, banner, field, hole, strokes, power,
            plates: [hole, strokes],
            body: [field, power],
            all: [backdrop, title, menu, hole, strokes, field, power, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
