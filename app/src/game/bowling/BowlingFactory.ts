import { ActionBar, PhysicsField, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BowlingLogic } from './BowlingLogic';
import type { BowlingConfig } from './config';
import { FIELD } from './lane';

export interface BowlingComponents extends PuzzleScreen {
    field: PhysicsField;
    frame: TextPlate;
    score: TextPlate;
    sheet: TextPlate;
    tools: ActionBar;
}

const ART = {
    lane: 'bowlingLane',
    pin: 'bowlingPin',
    ball: 'bowlingBall',
    hall: 'bowlingHall',
} as const;
const TITLE = 'bowlingTitle';
const BACKGROUND = GameFactory.backgroundRole('bowling');

/** Creates the „Боулинг“ screen in the gold skin: the lane, the frame and score, the score sheet line and the tools. */
export class BowlingFactory extends PuzzleFactory<BowlingConfig, BowlingComponents, BowlingLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];

    protected override get backgroundPicture(): string | null {
        return this.picture('hall') ?? this.optionalAsset(BACKGROUND);
    }

    picture(name: keyof typeof ART): string | null {
        return this.optionalAsset(ART[name]);
    }

    createLogic(): BowlingLogic {
        return new BowlingLogic();
    }

    createComponents(): BowlingComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, surface: false });
        const frame = kit.plate('', 170);
        const score = kit.plate('', 170);
        const sheet = kit.line('', 376, 26).asHint(t.aim);
        const tools = kit.bar(
            [
                { id: 'CURVE', label: t.curves[0] },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, frame, score, sheet, tools,
            plates: [frame, score],
            maximizeBoard: true,
            body: [field, sheet, tools],
            all: [backdrop, title, menu, frame, score, field, sheet, tools, banner],
        };
    }
}
