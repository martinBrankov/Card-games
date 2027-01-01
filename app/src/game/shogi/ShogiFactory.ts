import { ActionBar, Modal, PointBoard, type PlayerScore, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD as GOLD_SKIN, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ShogiLogic } from './ShogiLogic';
import type { ShogiConfig } from './config';
import { HAND_KINDS, SIZE } from './rules';

export interface ShogiComponents extends PuzzleScreen {
    board: PointBoard;
    you: PlayerScore;
    bot: PlayerScore;
    /** The opponent's pieces in hand, over the board. */
    botHand: TextPlate;
    status: TextPlate;
    /** The player's pieces in hand, one button a kind (a tap chooses it for a drop). */
    hand: ActionBar;
    tools: ActionBar;
}

const BOARD = 'shogiBoard';
const TITLE = 'shogiTitle';
const BACKGROUND = GameFactory.backgroundRole('shogi');

/** Creates the „Шоги“ screen in the gold skin: the 9 × 9 board, the pieces in hand, the score and the turn. */
export class ShogiFactory extends GameFactory<ShogiConfig, ShogiComponents, ShogiLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, BOARD, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD_SKIN, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ShogiLogic {
        return new ShogiLogic();
    }

    createComponents(): ShogiComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(PointBoard, {
            mode: 'cells',
            columns: SIZE,
            rows: SIZE,
            cell: 39,
            padding: 10,
            shape: 'pentagon',
            stars: [
                [3, 3],
                [6, 3],
                [3, 6],
                [6, 6],
            ],
            assets: { board: 0xe2c17a, face: 0xf3dca0, sides: [0x1b1b1b, 0x1b1b1b], accent: 0xc0392b, boardImage: this.optionalAsset(BOARD) },
        });
        const [you, bot] = kit.players(t.you, t.bot);
        const botHand = kit.line('', 370, 26);
        botHand.visible = false;
        const status = kit.line('', 370, 26);
        const hand = kit.bar(
            HAND_KINDS.map((kind) => ({ id: `drop:${kind}`, label: t.pieces.sente[kind] })),
            { maxWidth: 384, height: 44, fontSize: 18, gap: 5 },
        );
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 17 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, bot, botHand, status, hand, tools,
            plates: [],
            players: [you, bot],
            maximizeBoard: true,
            message: status,
            body: [botHand, board, hand, tools],
            all: [backdrop, title, menu, you, bot, botHand, board, status, hand, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
