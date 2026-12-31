import { ActionBar, Dice, LadderBoard, Modal, PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { LaddersLogic } from './LaddersLogic';
import type { LaddersConfig } from './config';

export interface LaddersComponents extends PuzzleScreen {
    board: LadderBoard;
    dice: Dice;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the board with its ladders and snakes, and the two pawns. */
const LADDERS_ART: readonly string[] = ['laddersBoard', 'laddersPawnRed', 'laddersPawnBlue'];
/** Where the 10 × 10 squares are in `laddersBoard` (43 … 980 px of 1024 each way). */
const BOARD_SQUARES = { left: 0.042, top: 0.042, right: 0.043, bottom: 0.043 };

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('ladders');

/**
 * Creates the „Змии и стълби“ screen in the gold skin: the board (the picture's ladders and snakes are
 * the ones in `LINKS`), a die over it, roll / new game.
 */
export class LaddersFactory extends GameFactory<LaddersConfig, LaddersComponents, LaddersLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...LADDERS_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): LaddersLogic {
        return new LaddersLogic();
    }

    createComponents(): LaddersComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const art = this.hasSkin(GOLD, ['laddersBoard']);
        const board = this.create(LadderBoard, {
            cell: art ? 35 : 36,
            inset: BOARD_SQUARES,
            assets: { boardImage: this.asset('laddersBoard'), pawnImages: [this.asset('laddersPawnRed'), this.asset('laddersPawnBlue')] },
        });
        const dice = this.create(Dice, { size: 64, whiteResin: true });
        const player = (name: string, role: string, side: 'left' | 'right') => this.create(PlayerScore, { side, image: this.asset(role), texts: { name } });
        const you = player(t.you, 'avatarPlayer', 'left');
        const bot = player(t.bot, 'avatarLeft', 'right');
        const status = kit.line('', 360, 26);
        const tools = kit.bar(
            [
                { id: 'ROLL', label: t.roll, gold: true },
                { id: 'NEW', label: t.newGame },
            ],
            { maxWidth: 320, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, dice, you, bot, status, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            body: [board, status, tools],
            overBoard: [dice],
            all: [backdrop, title, menu, you, bot, board, status, tools, dice, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
