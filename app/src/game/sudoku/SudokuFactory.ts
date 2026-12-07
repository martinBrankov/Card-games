import { ActionBar, CellGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SudokuLogic } from './SudokuLogic';
import type { SudokuConfig } from './config';

/** Colours of the digits on the parchment grid. */
export const SUDOKU_COLORS = { given: 0x2b1a0a, mine: 0x1d6b45, wrong: 0xc0392b, same: 0xe2c983 } as const;

export interface SudokuComponents extends PuzzleScreen {
    grid: CellGrid;
    mistakes: TextPlate;
    time: TextPlate;
    digits: ActionBar;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the parchment panel and the glow over a completed row / column / box (without them: drawn). */
const SUDOKU_ART: readonly string[] = ['sudokuBoard', 'sudokuBoxDone'];

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('sudoku');

/** Creates the „Судоку“ screen in the gold skin: the grid, the digit pad 1–9 and the tools. */
export class SudokuFactory extends GameFactory<SudokuConfig, SudokuComponents, SudokuLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...SUDOKU_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): SudokuLogic {
        return new SudokuLogic();
    }

    createComponents(): SudokuComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['sudokuBoard']);
        // the panel's walnut frame is 16 texture units (31 px of 930); drawn 11 px, the grid 4 px inside the parchment
        const grid = this.create(CellGrid, {
            rows: 9,
            cols: 9,
            cell: art ? 39 : 40,
            block: 3,
            textScale: 0.6,
            padding: art ? 15 : 6,
            frame: { edge: 16, border: 11 },
            assets: { frameImage: this.asset('sudokuBoard'), flashImage: this.asset('sudokuBoxDone') },
        });
        const mistakes = kit.plate('', 150);
        const time = kit.plate('', 150);
        const digits = kit.bar(
            Array.from({ length: 9 }, (_, i) => ({ id: String(i + 1), label: String(i + 1) })),
            { maxWidth: 384, height: 50, fontSize: 22, gap: 4 },
        );
        const tools = kit.bar(
            [
                { id: 'ERASE', label: t.erase },
                { id: 'NOTES', label: t.notes },
                { id: 'HINT', label: t.hint },
                { id: 'UNDO', label: t.undo },
                { id: 'NEW', label: t.menu.newGame, gold: true },
            ],
            { maxWidth: 384, fontSize: 14 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, mistakes, time, digits, tools,
            plates: [mistakes, time],
            body: [grid, digits, tools],
            all: [backdrop, title, menu, mistakes, time, grid, digits, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
