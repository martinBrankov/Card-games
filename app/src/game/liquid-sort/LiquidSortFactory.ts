import { ActionBar, Modal, TextPlate, TubeRack } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { LiquidSortLogic } from './LiquidSortLogic';
import type { LiquidSortConfig } from './config';
import { CAPACITY } from './rules';

export interface LiquidSortComponents extends PuzzleScreen {
    rack: TubeRack;
    moves: TextPlate;
    solved: TextPlate;
    status: TextPlate;
    tools: ActionBar;
}

const TITLE = 'liquidSortTitle';
const SHELF = 'liquidSortShelf';
const BACKGROUND = GameFactory.backgroundRole('liquid-sort');

/** Creates the „Сортирай течностите“ screen in the gold skin: the tubes on their shelves, the counters and the tools. */
export class LiquidSortFactory extends GameFactory<LiquidSortConfig, LiquidSortComponents, LiquidSortLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, SHELF, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): LiquidSortLogic {
        return new LiquidSortLogic();
    }

    createComponents(): LiquidSortComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const rack = this.create(TubeRack, { maxWidth: 376, maxHeight: 400, capacity: CAPACITY, assets: { shelfImage: this.optionalAsset(SHELF) } });
        const moves = kit.plate('', 170);
        const solved = kit.plate('', 170);
        const status = kit.line(t.start, 376, 26).asHint(t.start);
        const tools = kit.bar(
            [
                { id: 'UNDO', label: t.undo },
                { id: 'RESET', label: t.reset },
                { id: 'HINT', label: t.hint },
                { id: 'ADD', label: t.addTube },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 376, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, rack, moves, solved, status, tools,
            plates: [moves, solved],
            message: status,
            body: [rack, tools],
            all: [backdrop, title, menu, moves, solved, rack, status, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
