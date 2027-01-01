import { ActionBar, Modal, ColourSquareBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { ColourSquareLogic } from './ColourSquareLogic';
import type { ColourSquareConfig } from './config';

export interface ColourSquareComponents extends PuzzleScreen {
    board: ColourSquareBoard;
    task: TextPlate;
    placed: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'colourSquareTitle';
const BACKGROUND = GameFactory.backgroundRole('colour-square');

/** Creates the „Цветен квадрат“ screen in the gold skin: the board (frames and tray), the counters and the tools. */
export class ColourSquareFactory extends GameFactory<ColourSquareConfig, ColourSquareComponents, ColourSquareLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'colourSquareBoard', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit(
            (type, settings) => this.create(type as never, settings as never) as never,
            (role) => this.asset(role),
            this.hasSkin(GOLD, GoldSkin.wideRoles),
            this.optionalAsset(BACKGROUND),
        );
        return this.kitCache;
    }

    createLogic(): ColourSquareLogic {
        return new ColourSquareLogic();
    }

    createComponents(): ColourSquareComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(ColourSquareBoard, { assets: { board: this.optionalAsset('colourSquareBoard') } });
        const task = kit.plate('', 187);
        const placed = kit.plate('', 155);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'FLIP', label: t.flip },
                { id: 'HINT', label: t.hint },
                { id: 'RESET', label: t.reset },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 360, fontSize: 14 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop,
            title,
            menu,
            banner,
            board,
            task,
            placed,
            status,
            tools,
            plates: [task, placed],
            message: status,
            body: [board, tools],
            all: [backdrop, title, menu, task, placed, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        if (settings.message) return this.kit.dialog({ ...settings, buttons: settings.buttons.filter((b) => b.value === 'back') });
        return this.kit.dialog({
            ...settings,
            grid: true,
            buttons: settings.buttons.map((b, i) => (b.value.startsWith('level:') ? { ...b, label: i + 1 + ' · ' + b.label.split(' · ').pop() } : b)),
        });
    }
}
