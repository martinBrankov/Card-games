import { ActionBar, LineBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ConnectColoursLogic } from './ConnectColoursLogic';
import type { ConnectColoursConfig } from './config';
import { LEVELS } from './rules';

export interface ConnectColoursComponents extends PuzzleScreen {
    board: LineBoard;
    joined: TextPlate;
    filled: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'connectColoursTitle';
const BACKGROUND = GameFactory.backgroundRole('connect-colours');

/** Creates the „Свържи цветовете“ screen in the gold skin: the board of dots, the counters and the tools. */
export class ConnectColoursFactory extends GameFactory<ConnectColoursConfig, ConnectColoursComponents, ConnectColoursLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'bubblesOrb', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): ConnectColoursLogic {
        return new ConnectColoursLogic();
    }

    createComponents(): ConnectColoursComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(LineBoard, { assets: { bubblesOrbImage: this.optionalAsset('bubblesOrb') }, size: (LEVELS[this.config.level] ?? LEVELS.easy).size, side: 370 });
        const joined = kit.plate('', 170);
        const filled = kit.plate('', 190);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'CLEAR', label: t.clear },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 360, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, joined, filled, status, tools,
            plates: [joined, filled],
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, joined, filled, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
