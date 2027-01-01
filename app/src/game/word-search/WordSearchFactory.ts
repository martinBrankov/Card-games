import { ActionBar, CellGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { WordSearchLogic } from './WordSearchLogic';
import type { WordSearchConfig } from './config';
import { LEVELS } from './rules';

export interface WordSearchComponents extends PuzzleScreen {
    grid: CellGrid;
    theme: TextPlate;
    count: TextPlate;
    /** The words to find (found ones ticked). */
    list: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'wordSearchTitle';
const BACKGROUND = GameFactory.backgroundRole('word-search');

/** Creates the „Търсене на думи“ screen in the gold skin: the letters on Судоку's parchment, the word list, the tools. */
export class WordSearchFactory extends GameFactory<WordSearchConfig, WordSearchComponents, WordSearchLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'sudokuBoard', 'sudokuBoxDone', 'wordSearchPaper', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): WordSearchLogic {
        return new WordSearchLogic();
    }

    createComponents(): WordSearchComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const size = (LEVELS[this.config.level] ?? LEVELS.easy).size;
        const art = this.hasSkin(GOLD, ['sudokuBoard']);
        const grid = this.create(CellGrid, {
            rows: size,
            cols: size,
            cell: this.config.cells[this.config.level] ?? 36,
            textScale: 0.56,
            font: 'serif',
            padding: art ? 15 : 6,
            frame: { edge: 16, border: 11 },
            assets: { wordSearchPaperImage: this.optionalAsset('wordSearchPaper'),  frameImage: this.optionalAsset('sudokuBoard'), flashImage: this.optionalAsset('sudokuBoxDone'), highlight: 0xf0c96e },
        });
        const theme = kit.plate('', 230);
        const count = kit.plate('', 150);
        const list = this.create(TextPlate, { width: 380, height: 58, texts: { text: '' }, color: kit.gold.cream, multiline: true, wrap: true, fontScale: 0.34, assets: { background: null, icon: null } });
        const status = kit.line(t.start, 360, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 280, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, theme, count, list, status, tools,
            plates: [theme, count],
            message: status,
            body: [grid, list, tools],
            all: [backdrop, title, menu, theme, count, grid, status, list, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
