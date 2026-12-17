import { ActionBar, Modal, TangramBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { TangramLogic } from './TangramLogic';
import type { TangramConfig } from './config';
import { COLS, ROWS } from './rules';

export interface TangramComponents extends PuzzleScreen {
    board: TangramBoard;
    time: TextPlate;
    solved: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'tangramTitle';
const BACKGROUND = GameFactory.backgroundRole('tangram');

/** Creates the „Танграм“ screen in the gold skin: the board (figure + pieces), the counters and the tools. */
export class TangramFactory extends GameFactory<TangramConfig, TangramComponents, TangramLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'wordSearchPaper', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): TangramLogic {
        return new TangramLogic();
    }

    createComponents(): TangramComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(TangramBoard, { assets: { wordSearchPaperImage: this.optionalAsset('wordSearchPaper') }, cols: COLS, rows: ROWS, unit: 30 });
        const time = kit.plate('', 170);
        const solved = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'RESET', label: t.reset },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 360, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, time, solved, status, tools,
            plates: [time, solved],
            body: [board, status, tools],
            all: [backdrop, title, menu, time, solved, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
