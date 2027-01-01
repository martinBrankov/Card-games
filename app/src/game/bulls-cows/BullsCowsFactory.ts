import { ActionBar, CellGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BullsCowsLogic } from './BullsCowsLogic';
import type { BullsCowsConfig } from './config';
import { levelOf } from './rules';

export interface BullsCowsComponents extends PuzzleScreen {
    /** One row per try: the digits, then bulls and cows. */
    grid: CellGrid;
    tries: TextPlate;
    best: TextPlate;
    status: TextPlate;
    legend: TextPlate;
    /** The digits 1–5 and 6–0. */
    keysTop: ActionBar;
    keysBottom: ActionBar;
    actions: ActionBar;
}

/** The parchment panel of Судоку (optional role of the gold pack; without it: drawn). */
const PANEL = 'sudokuBoard';
const TITLE = 'bullsCowsTitle';
const BACKGROUND = GameFactory.backgroundRole('bulls-cows');

/** Creates the „Бикове и крави“ screen in the gold skin: the tries on parchment, the digit keys, „Провери“. */
export class BullsCowsFactory extends GameFactory<BullsCowsConfig, BullsCowsComponents, BullsCowsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, PANEL, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): BullsCowsLogic {
        return new BullsCowsLogic();
    }

    /** The grid's size for a level: rows = tries, columns = digits + bulls + cows. */
    gridSize(level: string): { rows: number; cols: number; cell: number } {
        const { digits, tries } = levelOf(level);
        return { rows: tries, cols: digits + 2, cell: this.config.cells[level] ?? 30 };
    }

    createComponents(): BullsCowsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const panel = this.optionalAsset(PANEL);
        const grid = this.create(CellGrid, {
            ...this.gridSize(this.config.level),
            textScale: 0.58,
            padding: panel ? 15 : 6,
            frame: { edge: 16, border: 11 },
            assets: { frameImage: panel },
        });
        const tries = kit.plate('', 150);
        const best = kit.plate('', 170);
        const status = kit.line('', 360, 28);
        const legend = kit.line(t.legend, 360, 20);
        const keys = (digits: string) => kit.bar(digits.split('').map((d) => ({ id: d, label: d })), { maxWidth: 330, height: 46, fontSize: 22, gap: 6 });
        const keysTop = keys('12345');
        const keysBottom = keys('67890');
        const actions = kit.bar(
            [
                { id: 'BACK', label: t.back },
                { id: 'GUESS', label: t.guess, gold: true },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 330, height: 48, fontSize: 18 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, tries, best, status, legend, keysTop, keysBottom, actions,
            plates: [tries, best],
            maximizeBoard: true,
            message: status,
            body: [grid, legend, keysTop, keysBottom, actions],
            all: [backdrop, title, menu, tries, best, grid, legend, status, keysTop, keysBottom, actions, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
