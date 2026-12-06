import { ActionBar, GemBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { JewelsLogic } from './JewelsLogic';
import type { JewelsConfig } from './config';
import { SHAPE } from './rules';

export interface JewelsComponents extends PuzzleScreen {
    board: GemBoard;
    levelPlate: TextPlate;
    score: TextPlate;
    moves: TextPlate;
    tools: ActionBar;
}

/** Creates the „Скъпоценности“ screen in the gold skin: the gem board, three counters, hint / next / retry. */
export class JewelsFactory extends GameFactory<JewelsConfig, JewelsComponents, JewelsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = PUZZLE_WIDE_ROLES;
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles));
        return this.kitCache;
    }

    createLogic(): JewelsLogic {
        return new JewelsLogic();
    }

    createComponents(): JewelsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(GemBoard, { rows: SHAPE.rows, cols: SHAPE.cols, cell: 46 });
        const levelPlate = kit.plate('', 100);
        const score = kit.plate('', 150);
        const moves = kit.plate('', 110);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'NEXT', label: t.next, gold: true },
                { id: 'RETRY', label: t.retry, gold: true },
            ],
            { maxWidth: 260, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, levelPlate, score, moves, tools,
            plates: [levelPlate, score, moves],
            body: [board, tools],
            all: [backdrop, title, menu, levelPlate, score, moves, board, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
