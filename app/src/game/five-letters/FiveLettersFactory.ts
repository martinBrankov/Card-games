import { ActionBar, CellGrid, LetterPicker, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FiveLettersLogic } from './FiveLettersLogic';
import type { FiveLettersConfig } from './config';
import { LENGTH, TRIES } from './rules';

export interface FiveLettersComponents extends PuzzleScreen {
    grid: CellGrid;
    tries: TextPlate;
    streak: TextPlate;
    status: TextPlate;
    keys: LetterPicker;
    tools: ActionBar;
}

const TITLE = 'fiveLettersTitle';
const BACKGROUND = GameFactory.backgroundRole('five-letters');

/** Creates the „Дума от 5 букви“ screen in the gold skin: the rows of tries, the letter keys and the buttons. */
export class FiveLettersFactory extends GameFactory<FiveLettersConfig, FiveLettersComponents, FiveLettersLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): FiveLettersLogic {
        return new FiveLettersLogic();
    }

    /** A cell of the grid for so many tries (the grid keeps about the same height). */
    cellFor(tries: number): number {
        return tries >= 7 ? 44 : tries === 6 ? 50 : 54;
    }

    createComponents(): FiveLettersComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const tries = TRIES[this.config.level] ?? 6;
        const grid = this.create(CellGrid, {
            rows: tries,
            cols: LENGTH,
            cell: this.cellFor(tries),
            textScale: 0.6,
            font: 'serif',
            padding: 8,
            assets: { frame: 0x10241a, frameEdge: 0xc9a24b, background: 0x1a3426, line: 0x0b1a12, selected: 0xf0c96e },
        });
        const triesPlate = kit.plate('', 140);
        const streak = kit.plate('', 140);
        const status = kit.line(t.start, 370, 26).asHint(t.start);
        const keys = this.create(LetterPicker, { pickTried: true, keyWidth: 42, keyHeight: 44, gap: 4 });
        const tools = kit.bar(
            [
                { id: 'ERASE', label: t.erase },
                { id: 'GUESS', label: t.guess, gold: true },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 340, height: 46, fontSize: 17 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, tries: triesPlate, streak, status, keys, tools,
            plates: [triesPlate, streak],
            message: status,
            body: [grid, keys, tools],
            all: [backdrop, title, menu, triesPlate, streak, grid, status, keys, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
