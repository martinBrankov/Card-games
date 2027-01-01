import { ActionBar, Modal, NonogramBoard, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { NonogramLogic } from './NonogramLogic';
import type { NonogramConfig } from './config';
import { LEVELS } from './rules';

export interface NonogramComponents extends PuzzleScreen {
    board: NonogramBoard;
    time: TextPlate;
    size: TextPlate;
    status: TextPlate;
    /** Fill or cross out. */
    modes: ActionBar;
    tools: ActionBar;
}

const TITLE = 'nonogramTitle';
const BACKGROUND = GameFactory.backgroundRole('nonogram');

/** Creates the „Японски кръстословици“ screen in the gold skin: the squares with their clue strips, the modes and the tools. */
export class NonogramFactory extends GameFactory<NonogramConfig, NonogramComponents, NonogramLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): NonogramLogic {
        return new NonogramLogic();
    }

    /** The board's measures for a level. */
    measures(level: string): { rows: number; cols: number; cell: number; slots: number; clueCell: number; block: number } {
        const { size, slots } = LEVELS[level] ?? LEVELS.easy;
        const m = this.config.measures[level] ?? this.config.measures.easy;
        return { rows: size, cols: size, slots, ...m };
    }

    createComponents(): NonogramComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const board = this.create(NonogramBoard, this.measures(this.config.level));
        const time = kit.plate('', 150);
        const size = kit.plate('', 120);
        const status = kit.line(t.status, 370, 24).asHint(t.status);
        const modes = kit.bar(
            [
                { id: 'FILL', label: t.fill, gold: true },
                { id: 'CROSS', label: t.cross },
            ],
            { maxWidth: 300, height: 44, fontSize: 16 },
        );
        const tools = kit.bar(
            [
                { id: 'HINT', label: t.hint },
                { id: 'UNDO', label: t.undo },
                { id: 'NEW', label: t.newGame, gold: true },
            ],
            { maxWidth: 360, fontSize: 15 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, board, time, size, status, modes, tools,
            plates: [time, size],
            message: status,
            body: [board, modes, tools],
            all: [backdrop, title, menu, time, size, board, status, modes, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
