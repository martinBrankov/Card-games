import { ActionBar, DotsBoard, Modal, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { DotsLogic } from './DotsLogic';
import type { DotsConfig } from './config';
import { GRID } from './rules';

export const DOTS_COLORS: [number, number] = [0xd9534f, 0x4a90d9];

export interface DotsComponents extends PuzzleScreen {
    board: DotsBoard;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the board, a dot, the lines and boxes of the two players (without them: drawn). */
const DOTS_ART: readonly string[] = ['dotsBoard', 'dotsDot', 'dotsLineRed', 'dotsLineBlue', 'dotsBoxRed', 'dotsBoxBlue'];
/** Where the dots go in `dotsBoard`: a margin inside its felt (the frame is 45 px of 934). */
const BOARD_DOTS = { left: 0.1, top: 0.1, right: 0.1, bottom: 0.1 };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('dots');

/** Creates the „Точки и квадратчета“ screen in the gold skin: the dots, the boxes each holds, the turn. */
export class DotsFactory extends GameFactory<DotsConfig, DotsComponents, DotsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DOTS_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): DotsLogic {
        return new DotsLogic();
    }

    createComponents(): DotsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['dotsBoard']);
        const board = this.create(DotsBoard, {
            rows: GRID.rows,
            cols: GRID.cols,
            cell: art ? 60 : 64,
            inset: BOARD_DOTS,
            assets: {
                players: DOTS_COLORS,
                boardImage: this.asset('dotsBoard'),
                dotImage: this.asset('dotsDot'),
                lineImages: [this.asset('dotsLineRed'), this.asset('dotsLineBlue')],
                boxImages: [this.asset('dotsBoxRed'), this.asset('dotsBoxBlue')],
            },
        });
        const [you, bot] = kit.players(t.you, t.bot);
        you.commands.emit('setColor', DOTS_COLORS[0]);
        bot.commands.emit('setColor', DOTS_COLORS[1]);
        const status = kit.line('', 360, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, bot, status, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, you, bot, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
