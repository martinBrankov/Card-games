import { ActionBar, Modal, PegBoard, type PlayerScore, TextPlate, type PegPoint } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { HalmaLogic } from './HalmaLogic';
import type { HalmaConfig } from './config';
import { HOLES, HOME } from './rules';

export interface HalmaComponents extends PuzzleScreen {
    board: PegBoard;
    you: PlayerScore;
    bot: PlayerScore;
    moves: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Pictures of the gold pack: the player's and Георги's marbles (without them: drawn) and the title. */
const MARBLES = ['halmaGold', 'halmaBlue'] as const;
const TITLE = 'halmaTitle';
const BACKGROUND = GameFactory.backgroundRole('halma');
const SQRT3 = Math.sqrt(3);

/** A hole in board units: neighbours 1 apart. */
const unitOf = (row: number, x2: number): PegPoint => ({ x: x2 / 2, y: (row * SQRT3) / 2 });

/** The star's two triangles, pushed out from their centres so the plate reaches past the outer holes. */
function starOutline(): PegPoint[][] {
    const grow = (tri: PegPoint[]) => {
        const cx = (tri[0].x + tri[1].x + tri[2].x) / 3;
        const cy = (tri[0].y + tri[1].y + tri[2].y) / 3;
        return tri.map((p) => ({ x: cx + (p.x - cx) * 1.22, y: cy + (p.y - cy) * 1.22 }));
    };
    return [grow([unitOf(0, 0), unitOf(12, -12), unitOf(12, 12)]), grow([unitOf(4, -12), unitOf(4, 12), unitOf(16, 0)])];
}

/** Creates the „Китайска дама“ screen in the gold skin: the wooden star, the score, the move count and the turn. */
export class HalmaFactory extends GameFactory<HalmaConfig, HalmaComponents, HalmaLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...MARBLES, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): HalmaLogic {
        return new HalmaLogic();
    }

    createComponents(): HalmaComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(PegBoard, {
            holes: HOLES.map((h) => unitOf(h.row, h.x2)),
            unit: 25,
            padding: 38,
            outline: starOutline(),
            zones: [
                { holes: [...HOME.player], color: 0xe0b046 },
                { holes: [...HOME.bot], color: 0x2f6fd0 },
            ],
            assets: { marbleImages: MARBLES.map((role) => this.optionalAsset(role)) },
        });
        const [you, bot] = kit.players(t.you, t.bot, true);
        const moves = kit.betweenPlayers();
        const status = kit.line('', 360, 28);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 17 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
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
