import { ActionBar, Modal, PointBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { XiangqiLogic } from './XiangqiLogic';
import type { XiangqiConfig } from './config';
import { COLS, ROWS } from './rules';

export interface XiangqiComponents extends PuzzleScreen {
    board: PointBoard;
    score: TextPlate;
    moves: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TYPES = ['General', 'Advisor', 'Elephant', 'Horse', 'Chariot', 'Cannon', 'Soldier'] as const;
/** Pictures of the pieces by side and type 1–7 (optional roles; without them: ivory discs with the letter). */
export const XIANGQI_PIECES = {
    red: TYPES.map((t) => `xiangqiRed${t}`),
    black: TYPES.map((t) => `xiangqiBlack${t}`),
} as const;
const BOARD = 'xiangqiBoard';
const TITLE = 'xiangqiTitle';
const BACKGROUND = GameFactory.backgroundRole('xiangqi');

/** The points of the soldiers and cannons, marked on the board. */
const MARKS = [
    ...[0, 2, 4, 6, 8].flatMap((f) => [3 * COLS + f, 6 * COLS + f]),
    ...[1, 7].flatMap((f) => [2 * COLS + f, 7 * COLS + f]),
];

/** Creates the „Китайски шах“ screen in the gold skin: the board of points with its river and palaces, the score and the turn. */
export class XiangqiFactory extends GameFactory<XiangqiConfig, XiangqiComponents, XiangqiLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...XIANGQI_PIECES.red, ...XIANGQI_PIECES.black, BOARD, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): XiangqiLogic {
        return new XiangqiLogic();
    }

    /** The picture of a piece, if the pack has it. */
    pieceImage(side: 'red' | 'black', type: number): string | null {
        const role = XIANGQI_PIECES[side][type - 1];
        return role ? this.optionalAsset(role) : null;
    }

    createComponents(): XiangqiComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(PointBoard, {
            columns: COLS,
            rows: ROWS,
            cell: 40,
            padding: 24,
            river: 4,
            palaces: [
                { col: 3, row: 0, cols: 2, rows: 2 },
                { col: 3, row: 7, cols: 2, rows: 2 },
            ],
            marks: MARKS,
            texts: { river: t.river },
            assets: { boardImage: this.optionalAsset(BOARD) },
        });
        const score = kit.plate('', 230);
        const moves = kit.plate('', 120);
        const status = kit.line('', 360, 28);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 17 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, score, moves, status, tools,
            plates: [score, moves],
            maximizeBoard: true,
            body: [board, status, tools],
            all: [backdrop, title, menu, score, moves, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
