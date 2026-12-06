import { ActionBar, MancalaBoard, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { MancalaLogic } from './MancalaLogic';
import type { MancalaConfig } from './config';

export interface MancalaComponents extends PuzzleScreen {
    board: MancalaBoard;
    you: TextPlate;
    bot: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

/** Creates the „Манкала“ screen in the gold skin: the wooden board with two rows of pits and two stores. */
export class MancalaFactory extends GameFactory<MancalaConfig, MancalaComponents, MancalaLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = PUZZLE_WIDE_ROLES;
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles));
        return this.kitCache;
    }

    createLogic(): MancalaLogic {
        return new MancalaLogic();
    }

    createComponents(): MancalaComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(MancalaBoard, { pitWidth: 42, pitHeight: 84, gap: 5, padding: 10 });
        const you = kit.plate('', 150);
        const bot = kit.plate('', 150);
        const status = kit.line('', 360, 26);
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 220, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, you, bot, status, tools,
            plates: [bot, you],
            body: [board, status, tools],
            all: [backdrop, title, menu, you, bot, board, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
