import { PhysicsField, PowerMeter, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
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
export class MiniGolfFactory extends PuzzleFactory<MiniGolfConfig, MiniGolfComponents, MiniGolfLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(MINI_GOLF_ART), TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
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
        const field = this.create(PhysicsField, { width: COURSE.width, height: COURSE.height, surface: false });
        const hole = kit.plate('', 176);
        const strokes = kit.plate('', 176);
        const power = kit.meter(t.power, t.hint, 300);
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, hole, strokes, power,
            plates: [hole, strokes],
            maximizeBoard: true,
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            body: [field, power],
            all: [backdrop, title, menu, hole, strokes, field, power, banner],
        };
    }
}
