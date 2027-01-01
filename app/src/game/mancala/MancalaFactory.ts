import { ActionBar, MancalaBoard, type PlayerScore, TextPlate, type MancalaArt } from '../../components';
import { PuzzleFactory } from '../puzzle-kit/PuzzleFactory';
import { GameFactory } from '../base/GameFactory';
import { PUZZLE_WIDE_ROLES } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { MancalaLogic } from './MancalaLogic';
import type { MancalaConfig } from './config';

export interface MancalaComponents extends PuzzleScreen {
    board: MancalaBoard;
    you: PlayerScore;
    bot: PlayerScore;
    status: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the board and glass seeds in six colours (without them: drawn). */
const SEEDS = [1, 2, 3, 4, 5, 6].map((n) => `mancalaSeed${n}`);
const MANCALA_ART: readonly string[] = ['mancalaBoard', ...SEEDS];
/** The pits and stores of `mancalaBoard`, measured on the 1280 × 413 px picture. */
const BOARD_PLACES: MancalaArt = {
    width: 390,
    columns: [302 / 1280, 439 / 1280, 574 / 1280, 710 / 1280, 844 / 1280, 978 / 1280],
    rows: [122 / 413, 289 / 413],
    pit: 116 / 1280,
    stores: [133 / 1280, 1145 / 1280],
    storeWidth: 160 / 1280,
    storeHeight: 316 / 413,
};

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('mancala');

/** Creates the „Манкала“ screen in the gold skin: the wooden board with two rows of pits and two stores. */
export class MancalaFactory extends PuzzleFactory<MancalaConfig, MancalaComponents, MancalaLogic> {
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...MANCALA_ART, BACKGROUND];

    protected override get backgroundPicture(): string | null {
        return this.optionalAsset(BACKGROUND);
    }

    createLogic(): MancalaLogic {
        return new MancalaLogic();
    }

    createComponents(): MancalaComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(MancalaBoard, {
            vertical: true,
            pitWidth: 42,
            pitHeight: 84,
            gap: 5,
            padding: 10,
            art: BOARD_PLACES,
            assets: { boardImage: this.asset('mancalaBoard'), seedImages: SEEDS.map((role) => this.asset(role)) },
        });
        const [you, bot] = kit.players(t.you, t.bot);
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
}
