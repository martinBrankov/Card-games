import { ActionBar, Modal, SnakeField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SnakeLogic } from './SnakeLogic';
import type { SnakeConfig } from './config';
import { COLS, LEVELS, ROWS } from './rules';

export interface SnakeComponents extends PuzzleScreen {
    field: SnakeField;
    score: TextPlate;
    best: TextPlate;
    status: TextPlate;
    pad: ActionBar;
}

const TITLE = 'snakeTitle';
const BACKGROUND = GameFactory.backgroundRole('snake');

/** Creates the „Змия“ screen in the gold skin: the field, the counters and the arrows. */
export class SnakeFactory extends GameFactory<SnakeConfig, SnakeComponents, SnakeLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'snakeLawn', 'snakeHead', 'snakeApple', 'snakeBody', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): SnakeLogic {
        return new SnakeLogic();
    }

    createComponents(): SnakeComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(SnakeField, { transparent: true, assets: { snakeHeadImage: this.optionalAsset('snakeHead'), snakeAppleImage: this.optionalAsset('snakeApple'), snakeBodyImage: this.optionalAsset('snakeBody') }, cols: COLS, rows: ROWS, cell: 22, wrap: (LEVELS[this.config.level] ?? LEVELS.easy).wrap });
        const score = kit.plate('', 170);
        const best = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const pad = kit.bar(
            [
                { id: 'LEFT', label: t.left },
                { id: 'UP', label: t.up },
                { id: 'DOWN', label: t.down },
                { id: 'RIGHT', label: t.right },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 376, fontSize: 18 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, best, status, pad,
            plates: [score, best],
            maximizeBoard: true,
            message: status,
            body: [field, pad],
            all: [backdrop, title, menu, score, best, field, status, pad, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
