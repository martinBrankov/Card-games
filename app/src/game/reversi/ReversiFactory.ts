import { ActionBar, Modal, StoneBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ReversiLogic } from './ReversiLogic';
import type { ReversiConfig } from './config';
import { SIZE } from './rules';

export interface ReversiComponents extends PuzzleScreen {
    board: StoneBoard;
    you: TextPlate;
    bot: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Creates the „Реверси“ screen in the gold skin: a green 8 × 8 board with discs, the counts and the turn. */
export class ReversiFactory extends GameFactory<ReversiConfig, ReversiComponents, ReversiLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = PUZZLE_WIDE_ROLES;
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles));
        return this.kitCache;
    }

    createLogic(): ReversiLogic {
        return new ReversiLogic();
    }

    createComponents(): ReversiComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(StoneBoard, {
            size: SIZE,
            cell: 44,
            mode: 'cells',
            padding: 12,
            assets: { board: 0x1d6b45, boardEdge: 0xc9a24b, line: 0x0b2416, hint: 0x0b2416, last: 0xd9534f, win: 0xf0c96e },
        });
        const you = kit.plate('', 150);
        const bot = kit.plate('', 150);
        const status = kit.line('', 360, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, bot, status, tools,
            plates: [you, bot],
            body: [board, status, tools],
            all: [backdrop, title, menu, you, bot, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
