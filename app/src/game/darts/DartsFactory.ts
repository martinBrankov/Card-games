import { ActionBar, DartBoard, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { DartsLogic } from './DartsLogic';
import type { DartsConfig } from './config';
import { LEVELS, RINGS, SECTORS } from './rules';

export interface DartsComponents extends PuzzleScreen {
    board: DartBoard;
    left: TextPlate;
    darts: TextPlate;
    status: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const TITLE = 'dartsTitle';
const BACKGROUND = GameFactory.backgroundRole('darts');

/** Creates the „Дартс“ screen in the gold skin: the board, the score left and darts thrown, the lines and the tools. */
export class DartsFactory extends PuzzleFactory<DartsConfig, DartsComponents, DartsLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'dartsWood', TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): DartsLogic {
        return new DartsLogic();
    }

    createComponents(): DartsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const lv = LEVELS[this.config.level] ?? LEVELS.easy;
        const board = this.create(DartBoard, { assets: { dartsWoodImage: this.optionalAsset('dartsWood') }, radius: 150, margin: 26, sectors: SECTORS, rings: { bull: RINGS.bull, outerBull: RINGS.outerBull, trebleIn: RINGS.trebleIn, trebleOut: RINGS.trebleOut, doubleIn: RINGS.doubleIn }, wobble: lv.wobble });
        const left = kit.plate('', 170);
        const darts = kit.plate('', 170);
        const status = kit.line(t.aim, 376, 26).asHint(t.aim);
        const hint = kit.line('', 376, 26).asHint();
        const tools = kit.bar(
            [
                { id: 'NEXT', label: t.next },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 300, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, left, darts, status, hint, tools,
            plates: [left, darts],
            message: status,
            body: [board, hint, tools],
            all: [backdrop, title, menu, left, darts, board, status, hint, tools, banner],
        };
    }
}
