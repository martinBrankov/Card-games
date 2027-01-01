import { ActionBar, BubbleField, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BubblesLogic } from './BubblesLogic';
import type { BubblesConfig } from './config';
import { CANNON, COLS, MAX_ANGLE, ROWS } from './rules';

export interface BubblesComponents extends PuzzleScreen {
    field: BubbleField;
    score: TextPlate;
    best: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'bubblesTitle';
const BACKGROUND = GameFactory.backgroundRole('bubbles');

/** Creates the „Балончета“ screen in the gold skin: the field with the cannon, the counters and the tools. */
export class BubblesFactory extends PuzzleFactory<BubblesConfig, BubblesComponents, BubblesLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'bubblesOrb', TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): BubblesLogic {
        return new BubblesLogic();
    }

    createComponents(): BubblesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(BubbleField, { assets: { bubblesOrbImage: this.optionalAsset('bubblesOrb') }, cols: COLS, rows: ROWS, unit: 32, cannon: CANNON, maxAngle: MAX_ANGLE });
        const score = kit.plate('', 170);
        const best = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'SWAP', label: t.swap },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, best, status, tools,
            plates: [score, best],
            message: status,
            body: [field, tools],
            all: [backdrop, title, menu, score, best, field, status, tools, banner],
        };
    }
}
