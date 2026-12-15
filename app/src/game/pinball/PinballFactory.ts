import { Modal, PhysicsField, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { PinballLogic } from './PinballLogic';
import type { PinballConfig } from './config';
import { PIN } from './table';

export interface PinballComponents extends PuzzleScreen {
    field: PhysicsField;
    score: TextPlate;
    balls: TextPlate;
    hint: TextPlate;
}

/** GPT pictures of „Пинбол“ in the gold pack (`gold/games/pinball/…`; without them: drawn). */
export const PINBALL_ART = { playfield: 'pinballPlayfield', ball: 'pinballBall', bumper: 'pinballBumper', flipper: 'pinballFlipper', kicker: 'pinballKicker', target: 'pinballTarget', rail: 'pinballRail', plunger: 'pinballPlunger' } as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'pinballTitle';
const BACKGROUND = GameFactory.backgroundRole('pinball');

/** Creates the „Пинбол“ screen in the gold skin: the table (physics field), score and balls. */
export class PinballFactory extends GameFactory<PinballConfig, PinballComponents, PinballLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(PINBALL_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof PINBALL_ART): string | null {
        return this.optionalAsset(PINBALL_ART[key]);
    }

    createLogic(): PinballLogic {
        return new PinballLogic();
    }

    createComponents(): PinballComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: PIN.width, height: PIN.height, radius: 20, assets: { background: this.art('playfield'), color: 0x0c1430, edge: 0xc9a24b } });
        const score = kit.plate('', 160);
        const balls = kit.plate('', 196);
        const hint = kit.line(t.launch, 340, 22);
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            restartButton: kit.restartButton(this.config.texts.menu.newGame),
            backdrop, title, menu, banner, field, score, balls, hint,
            plates: [score, balls],
            body: [field, hint],
            all: [backdrop, title, menu, score, balls, field, hint, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
