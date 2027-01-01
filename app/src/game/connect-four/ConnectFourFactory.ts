import { ActionBar, DropBoard, Modal, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ConnectFourLogic } from './ConnectFourLogic';
import type { ConnectFourConfig } from './config';
import { COLUMNS, ROWS } from './rules';

export interface ConnectFourComponents extends PuzzleScreen {
    board: DropBoard;
    you: PlayerScore;
    bot: PlayerScore;
    draws: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Pictures of the gold pack: the player's and Георги's discs (without them: drawn) and the title. */
const DISCS = ['connectFourGold', 'connectFourRed'] as const;
const TITLE = 'connectFourTitle';
const BACKGROUND = GameFactory.backgroundRole('connect-four');

/** Creates the „Четири в редица“ screen in the gold skin: the upright 7 × 6 board, the score and the turn. */
export class ConnectFourFactory extends GameFactory<ConnectFourConfig, ConnectFourComponents, ConnectFourLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...DISCS, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ConnectFourLogic {
        return new ConnectFourLogic();
    }

    createComponents(): ConnectFourComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(DropBoard, {
            columns: COLUMNS,
            rows: ROWS,
            cell: 50,
            padding: 12,
            assets: { discImages: DISCS.map((role) => this.optionalAsset(role)) },
        });
        const [you, bot] = kit.players(t.you, t.bot, true);
        const draws = kit.betweenPlayers();
        const status = kit.line('', 360, 28);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 17 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, draws, bot, status, tools,
            plates: [],
            players: [you, draws, bot],
            maximizeBoard: true,
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, you, draws, bot, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
