import { ActionBar, CellGrid, LetterPicker, TextPlate } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { GOLD } from '../skins/GoldSkin';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { CrosswordLogic } from './CrosswordLogic';
import type { CrosswordConfig } from './config';
import { LEVELS } from './rules';

export interface CrosswordComponents extends PuzzleScreen {
    grid: CellGrid;
    time: TextPlate;
    words: TextPlate;
    /** The chosen word's clue. */
    clue: TextPlate;
    keys: LetterPicker;
    tools: ActionBar;
}

const TITLE = 'crosswordTitle';
const BACKGROUND = GameFactory.backgroundRole('crossword');
/** Судоку's parchment and Бесеница's keys (optional roles of the gold pack). */
const BORROWED = ['sudokuBoard', 'sudokuBoxDone', 'hangmanKey', 'hangmanKeyHit', 'hangmanKeyMiss'];

/** Creates the „Кръстословица“ screen in the gold skin: the grid on parchment, the clue, the letter keys and the tools. */
export class CrosswordFactory extends PuzzleFactory<CrosswordConfig, CrosswordComponents, CrosswordLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...BORROWED, TITLE, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): CrosswordLogic {
        return new CrosswordLogic();
    }

    createComponents(): CrosswordComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const size = (LEVELS[this.config.level] ?? LEVELS.easy).size;
        const art = this.hasSkin(GOLD, ['sudokuBoard']);
        const grid = this.create(CellGrid, {
            rows: size,
            cols: size,
            cell: this.config.cells[this.config.level] ?? 33,
            textScale: 0.58,
            font: 'serif',
            padding: art ? 15 : 6,
            frame: { edge: 16, border: 11 },
            assets: { frameImage: this.optionalAsset('sudokuBoard'), flashImage: this.optionalAsset('sudokuBoxDone'), highlight: 0xf0c96e, notes: 0x6b4a26 },
        });
        const time = kit.plate('', 150);
        const words = kit.plate('', 140);
        const clue = this.create(TextPlate, { width: 380, height: 50, texts: { text: t.pick }, color: kit.gold.cream, multiline: true, wrap: true, fontScale: 0.4, assets: { background: kit.gold.plate(), icon: null } });
        const keys = this.create(LetterPicker, {
            keyWidth: 42,
            keyHeight: 40,
            gap: 4,
            assets: { keyImage: this.optionalAsset('hangmanKey'), hitImage: this.optionalAsset('hangmanKeyHit'), missImage: this.optionalAsset('hangmanKeyMiss') },
        });
        const tools = kit.bar(
            [
                { id: 'ERASE', label: t.erase },
                { id: 'HINT', label: t.hint },
                { id: 'CHECK', label: t.check },
                { id: 'NEXT', label: t.next, gold: true },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 384, height: 42, fontSize: 14 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, time, words, clue, keys, tools,
            plates: [time, words],
            body: [grid, clue, keys, tools],
            all: [backdrop, title, menu, time, words, grid, clue, keys, tools, banner],
        };
    }
}
