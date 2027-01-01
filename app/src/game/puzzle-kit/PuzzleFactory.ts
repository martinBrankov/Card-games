import type { Modal } from '../../components';
import { GameFactory, type GameConfigWithAssets } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import type { PuzzleScreen } from './PuzzleGame';
import { PUZZLE_ROLES, PuzzleKit, type PuzzleDialogButton } from './PuzzleKit';

/** What a puzzle's dialog says (`PuzzleGame.openMenu`, the game's own questions). */
export interface PuzzleDialog {
    title: string;
    message?: string;
    buttons: PuzzleDialogButton[];
}

/**
 * The factory of a game on the puzzle screen (`PuzzleGame`): the roles every one of them takes, its `PuzzleKit` in the
 * gold skin and its dialogs. A game adds its own roles, its background (`backgroundPicture`), its parts and its logic.
 */
export abstract class PuzzleFactory<Config extends GameConfigWithAssets, Parts extends PuzzleScreen, Logic> extends GameFactory<Config, Parts, Logic> {
    protected readonly assetRoles: readonly string[] = PUZZLE_ROLES;
    private kitCache: PuzzleKit | null = null;

    /** The game's themed background (asset name), or null = the green table. */
    protected get backgroundPicture(): string | null {
        return null;
    }

    protected get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.backgroundPicture);
        return this.kitCache;
    }

    dialog(settings: PuzzleDialog): Modal {
        return this.kit.dialog(settings);
    }
}
