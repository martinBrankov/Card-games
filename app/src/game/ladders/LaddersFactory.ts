import { ActionBar, Dice, LadderBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { LaddersLogic } from './LaddersLogic';
import type { LaddersConfig } from './config';

export interface LaddersComponents extends PuzzleScreen {
    board: LadderBoard;
    dice: Dice;
    you: TextPlate;
    bot: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Creates the „Змии и стълби“ screen in the gold skin: the drawn board, a die over it, roll / new game. */
export class LaddersFactory extends GameFactory<LaddersConfig, LaddersComponents, LaddersLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = PUZZLE_WIDE_ROLES;
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles));
        return this.kitCache;
    }

    createLogic(): LaddersLogic {
        return new LaddersLogic();
    }

    createComponents(): LaddersComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(LadderBoard, { cell: 36 });
        const dice = this.create(Dice, { size: 64 });
        const you = kit.plate('', 150);
        const bot = kit.plate('', 150);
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
            plates: [you, bot],
            body: [board, status, tools],
            overBoard: [dice],
            all: [backdrop, title, menu, you, bot, board, status, tools, dice, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
