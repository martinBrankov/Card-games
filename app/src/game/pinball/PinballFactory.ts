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

/** Classic cabinet artwork of „Пинбол“ in the gold pack (`gold/games/pinball/…`; without them: drawn). */
export const PINBALL_ART = { panel: 'pinballPanel', playfield: 'pinballPlayfield', ball: 'pinballBall', bumper: 'pinballBumper', flipper: 'pinballFlipper', kicker: 'pinballKicker', target: 'pinballTarget', rail: 'pinballRail', plunger: 'pinballPlunger' } as const;

/** The title picture (painted lettering). */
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
        const field = this.create(PhysicsField, { width: PIN.width, height: PIN.height, surface: true, assets: { background: this.art('playfield'), color: 0x154343 } });
        const panel = this.art('panel');
        const counter = (width: number, color: number) => panel ? this.create(TextPlate, {
            width, height: 40, font: 'ui', fontScale: 0.43, color, padding: 18, assets: { background: panel },
        }) : kit.plate('', width);
        const score = counter(144, 0xffda87);
        const balls = counter(212, 0xffe6af);
        const hint = kit.line(t.launch, 340, 22).asHint();
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, score, balls, hint,
            plates: [score, balls],
            maximizeBoard: true,
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            message: hint,
            body: [field],
            all: [backdrop, title, menu, score, balls, field, hint, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
