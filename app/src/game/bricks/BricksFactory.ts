import { ActionBar, PhysicsField, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BricksLogic } from './BricksLogic';
import type { BricksConfig } from './config';
import { FIELD } from './rules';

export interface BricksComponents extends PuzzleScreen {
    field: PhysicsField;
    score: TextPlate;
    state: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const ART = {
    field: 'bricksField',
    paddle: 'bricksPaddle',
    ball: 'bricksBall',
    blue: 'bricksBlue',
    purple: 'bricksPurple',
    gold: 'bricksGold',
    steel: 'bricksSteel',
} as const;
const TITLE = 'bricksTitle';
const BACKGROUND = GameFactory.backgroundRole('bricks');

/** Creates the „Тухлички“ screen in the gold skin: the field (bricks, paddle, ball), the counters and the tools. */
export class BricksFactory extends PuzzleFactory<BricksConfig, BricksComponents, BricksLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND, ...Object.values(ART)];

    protected override get backgroundPicture(): string | null {
        return this.picture('field') ?? this.optionalAsset(BACKGROUND);
    }

    picture(name: keyof typeof ART): string | null {
        return this.optionalAsset(ART[name]);
    }

    createLogic(): BricksLogic {
        return new BricksLogic();
    }

    createComponents(): BricksComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, surface: false });
        const score = kit.plate('', 170);
        const state = kit.plate('', 190);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'LAUNCH', label: t.launch },
                { id: 'NEXT', label: t.next, gold: true },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, state, status, tools,
            plates: [score, state],
            maximizeBoard: true,
            message: status,
            body: [field, tools],
            all: [backdrop, title, menu, score, state, field, status, tools, banner],
        };
    }
}
