import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { RailsLogic } from './RailsLogic';
import type { RailsConfig } from './config';

export interface RailsComponents extends PuzzleScreen {
    field: PhysicsField;
    puzzle: TextPlate;
    moves: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

/** The pictures of „Релси“ in the gold pack (`gold/games/rails/…`; without them the track is drawn as lines). */
export const RAILS_ART = {
    straight: 'railsStraight',
    curve: 'railsCurve',
    cross: 'railsCross',
    grass: 'railsGrass',
    rock: 'railsRock',
    bolt: 'railsBolt',
    /** The frame round a tile with track (Martin: the squares styled); without it a pale gold line. */
    frame: 'railsFrame',
    train: 'railsTrain',
    station: 'railsStation',
} as const;

const TITLE = 'railsTitle';
const BACKGROUND = GameFactory.backgroundRole('rails');
/** The field, px. */
export const RAILS_FIELD = { width: 360, height: 460 };

/** Creates the „Релси“ screen in the gold skin: the board of track tiles (a field), puzzle and moves plates, the hint, again / next. */
export class RailsFactory extends GameFactory<RailsConfig, RailsComponents, RailsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(RAILS_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof RAILS_ART): string | null {
        return this.optionalAsset(RAILS_ART[key]);
    }

    createLogic(): RailsLogic {
        return new RailsLogic();
    }

    createComponents(): RailsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: RAILS_FIELD.width, height: RAILS_FIELD.height, surface: false });
        const puzzle = kit.plate('', 210);
        const moves = kit.plate('', 150);
        const hint = kit.line(t.hint, 360, 22).asHint();
        const tools = kit.bar([{ id: 'RETRY', label: t.retry }, { id: 'NEXT', label: t.next, gold: true }], { maxWidth: 320, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, puzzle, moves, hint, tools,
            plates: [puzzle, moves],
            body: [field, hint, tools],
            all: [backdrop, title, menu, puzzle, moves, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
