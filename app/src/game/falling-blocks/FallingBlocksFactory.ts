import { ActionBar, BlockWell, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FallingBlocksLogic } from './FallingBlocksLogic';
import type { FallingBlocksConfig } from './config';
import { COLS, ROWS } from './rules';

export interface FallingBlocksComponents extends PuzzleScreen {
    well: BlockWell;
    score: TextPlate;
    lines: TextPlate;
    status: TextPlate;
    pad: ActionBar;
    drop: ActionBar;
}

export const NEXT_PANEL = 96;
const TITLE = 'fallingBlocksTitle';
const BACKGROUND = GameFactory.backgroundRole('falling-blocks');

/** Creates the „Падащи блокчета“ screen in the gold skin: the well with the next piece, the counters and the controls. */
export class FallingBlocksFactory extends GameFactory<FallingBlocksConfig, FallingBlocksComponents, FallingBlocksLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, 'fallingBlocksGem', TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): FallingBlocksLogic {
        return new FallingBlocksLogic();
    }

    createComponents(): FallingBlocksComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const well = this.create(BlockWell, { assets: { fallingBlocksGemImage: this.optionalAsset('fallingBlocksGem') }, cols: COLS, rows: ROWS, cell: 26, panel: NEXT_PANEL, texts: { next: t.next } });
        const score = kit.plate('', 170);
        const lines = kit.plate('', 170);
        const status = kit.line('', 376, 26);
        const size = 76;
        const pad = this.create(ActionBar, {
            maxWidth: 340, buttonHeight: size, gap: (340 - 3 * size) / 2, visible: ['LEFT', 'TURN', 'RIGHT'],
            actions: [
                { id: 'LEFT', label: t.left, directionPad: 'left', onDown: true },
                { id: 'TURN', label: t.turn, directionPad: 'rotate', onDown: true },
                { id: 'RIGHT', label: t.right, directionPad: 'right', onDown: true },
                { id: 'NEW', label: t.newGame, assets: kit.gold.button('gold') },
            ],
        });
        const drop = this.create(ActionBar, {
            maxWidth: size, buttonHeight: size,
            actions: [{ id: 'DROP', label: t.drop, directionPad: 'drop', onDown: true }],
        });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, well, score, lines, status, pad, drop,
            plates: [score, lines],
            body: [well, status, pad],
            all: [backdrop, title, menu, score, lines, well, status, pad, drop, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
