import { ActionBar, Modal, StoneBoard, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { GomokuLogic } from './GomokuLogic';
import type { GomokuConfig } from './config';
import { SIZE } from './rules';

export interface GomokuComponents extends PuzzleScreen {
    board: StoneBoard;
    you: PlayerScore;
    bot: PlayerScore;
    moves: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: its own board and the stones of Го (without them they are drawn). */
const GOMOKU_ART: readonly string[] = ['gomokuBoard', 'goStoneBlack', 'goStoneWhite'];

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('gomoku');

/** Creates the „Пет в редица“ screen in the gold skin: a wooden 13 × 13 board, the move count and the turn. */
export class GomokuFactory extends GameFactory<GomokuConfig, GomokuComponents, GomokuLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...GOMOKU_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): GomokuLogic {
        return new GomokuLogic();
    }

    createComponents(): GomokuComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const middle = Math.floor((SIZE * SIZE) / 2);
        const board = this.create(StoneBoard, {
            size: SIZE,
            cell: 28,
            mode: 'points',
            padding: 16,
            stars: [middle, 3 * SIZE + 3, 3 * SIZE + SIZE - 4, (SIZE - 4) * SIZE + 3, (SIZE - 4) * SIZE + SIZE - 4],
            assets: { boardImage: this.asset('gomokuBoard'), blackImage: this.asset('goStoneBlack'), whiteImage: this.asset('goStoneWhite') },
        });
        const [you, bot] = kit.players(t.you, t.bot, true);
        const moves = kit.betweenPlayers();
        const status = kit.line('', 360, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, moves, bot, status, tools,
            plates: [],
            players: [you, moves, bot],
            maximizeBoard: true,
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, you, moves, bot, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
