import { ActionBar, CellGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { KakuroLogic } from './KakuroLogic';
import type { KakuroConfig } from './config';

/** Colours of the digits on the parchment grid. */
export const KAKURO_COLORS = { given: 0x2b1a0a, mine: 0x1d6b45, wrong: 0xc0392b, same: 0xe2c983 } as const;

export interface KakuroComponents extends PuzzleScreen {
    grid: CellGrid;
    mistakes: TextPlate;
    time: TextPlate;
    /** The chosen cell's two runs: their sums and sizes. */
    runs: TextPlate;
    digits: ActionBar;
    tools: ActionBar;
}

/** Судоку's GPT pictures in the `gold` pack: the parchment panel and the glow over a completed row / column / box (without them: drawn). */
const SUDOKU_ART: readonly string[] = ['sudokuBoard', 'sudokuBoxDone'];
const TITLE = 'kakuroTitle';
const BACKGROUND = GameFactory.backgroundRole('kakuro');

/** Creates the „Какуро“ screen in the gold skin: a grid of clue and white cells on Судоку's parchment, the runs line, the digit pad and the tools. */
export class KakuroFactory extends GameFactory<KakuroConfig, KakuroComponents, KakuroLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...SUDOKU_ART, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): KakuroLogic {
        return new KakuroLogic();
    }

    createComponents(): KakuroComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['sudokuBoard']);
        // the panel's walnut frame is 16 texture units (31 px of 930); drawn 11 px, the grid 4 px inside the parchment
        const level = this.config.level;
        const size = { easy: 6, medium: 8, hard: 9 }[level] ?? 8;
        // the panel's walnut frame is 16 texture units (31 px of 930); drawn 11 px
        const grid = this.create(CellGrid, {
            rows: size,
            cols: size,
            cell: this.config.cells[level] ?? 44,
            block: 0,
            textScale: 0.6,
            padding: art ? 15 : 6,
            frame: { edge: 16, border: 11 },
            assets: { frameImage: this.asset('sudokuBoard'), flashImage: this.asset('sudokuBoxDone') },
        });
        const runs = kit.line(t.pick, 360, 24).asHint(t.pick);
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
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, mistakes, time, runs, digits, tools,
            plates: [mistakes, time],
            body: [grid, runs, digits, tools],
            all: [backdrop, title, menu, mistakes, time, grid, runs, digits, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
