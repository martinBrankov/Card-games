import { ActionBar, CellGrid, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { MinesLogic } from './MinesLogic';
import type { MinesConfig } from './config';
import { LEVELS } from './rules';

/** Colours of the numbers 1–8 (the usual ones, darker for the parchment) and of an exploded mine. */
export const MINE_COLORS = {
    numbers: [0x1f5fbf, 0x2e7d32, 0xc62828, 0x283593, 0x8e2424, 0x00796b, 0x212121, 0x616161],
    exploded: 0xd9534f,
} as const;

export interface MinesComponents extends PuzzleScreen {
    grid: CellGrid;
    minesLeft: TextPlate;
    time: TextPlate;
    tools: ActionBar;
}

/** GPT pictures in the `gold` pack: the tray, covered / open cells and the marks (without them: drawn). */
const MINES_ART: readonly string[] = ['minesTray', 'minesTile', 'minesTileOpen', 'minesFlag', 'minesFlagWrong', 'minesMine', 'minesMineHit'];

/** The game's themed background (optional role of the gold pack, under its table). */
const BACKGROUND = GameFactory.backgroundRole('minesweeper');

/** Creates the „Миночистач“ screen in the gold skin: the field and the mode / new game buttons. */
export class MinesFactory extends GameFactory<MinesConfig, MinesComponents, MinesLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...MINES_ART, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): MinesLogic {
        return new MinesLogic();
    }

    createComponents(): MinesComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const level = LEVELS[this.config.level] ?? LEVELS.easy;
        const art = this.hasSkin(GOLD, ['minesTray', 'minesTile', 'minesTileOpen']);
        // the tray's walnut frame is 28 texture units (56 px of 768), drawn 14 px around the field
        const grid = this.create(CellGrid, {
            rows: level.rows,
            cols: level.cols,
            cell: this.config.cells[this.config.level] ?? 36,
            textScale: 0.62,
            padding: art ? 14 : 6,
            lines: !art,
            frame: { edge: 28, border: 14 },
            assets: {
                background: 0xe9dcb6,
                frameImage: this.asset('minesTray'),
                raisedImage: this.asset('minesTile'),
                openImage: this.asset('minesTileOpen'),
                flagImage: this.asset('minesFlag'),
                crossImage: this.asset('minesFlagWrong'),
                mineImage: this.asset('minesMine'),
                mineHitImage: this.asset('minesMineHit'),
            },
        });
        const minesLeft = kit.plate('', 150);
        const time = kit.plate('', 150);
        const tools = kit.bar(
            [
                { id: 'MODE', label: t.open },
                { id: 'NEW', label: t.menu.newGame, gold: true },
            ],
            { maxWidth: 340, fontSize: 16 },
        );
        const backdrop = kit.backdrop();
        const title = kit.title(t.title);
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, grid, minesLeft, time, tools,
            plates: [minesLeft, time],
            body: [grid, tools],
            all: [backdrop, title, menu, minesLeft, time, grid, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
