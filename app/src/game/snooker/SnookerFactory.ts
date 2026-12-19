import { Modal, PhysicsField, PowerMeter, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { SnookerLogic } from './SnookerLogic';
import type { SnookerConfig } from './config';
import { COLOURS, colourOf, isRed, type Colour } from './rules';
import { TABLE } from './table';

export interface SnookerComponents extends PuzzleScreen {
    field: PhysicsField;
    you: TextPlate;
    bot: TextPlate;
    /** How strong the shot is (the pull of the finger, or Георги's shot); the ball on and the points left while no one pulls. */
    power: PowerMeter;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** GPT pictures of „Снукър“ in the gold pack (`gold/games/snooker/…`; Claude's placeholders until they come): the red and the six colours. */
export const SNOOKER_BALL_ROLES: Record<'red' | Colour, string> = Object.fromEntries((['red', ...COLOURS] as const).map((k) => [k, `snookerBall${cap(k)}`])) as Record<'red' | Colour, string>;
/** The table (GPT; drawn until it comes); the cue ball and the cue are Билярд's. */
export const SNOOKER_ART = { table: 'snookerTable', cueBall: 'billiardsBallCue', cue: 'billiardsCue' } as const;
/** The drawn balls' colours (without pictures). */
export const SNOOKER_BALL_COLORS: Record<'red' | Colour | 'cue', number> = { cue: 0xf6f1e4, red: 0xb81d24, yellow: 0xf2c81c, green: 0x2e9a52, brown: 0x7a4a24, blue: 0x1f4fb8, pink: 0xef8fb0, black: 0x141414 };

const TITLE = 'snookerTitle';
const BACKGROUND = GameFactory.backgroundRole('snooker');

/** The kind of ball `n` (0 = the cue ball). */
export function kindOf(n: number): 'red' | Colour | 'cue' {
    return n === 0 ? 'cue' : isRed(n) ? 'red' : (colourOf(n) ?? 'red');
}

/** Creates the „Снукър“ screen in the gold skin: the table (physics field), the two players' scores and the power meter. */
export class SnookerFactory extends GameFactory<SnookerConfig, SnookerComponents, SnookerLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(SNOOKER_BALL_ROLES), ...Object.values(SNOOKER_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The picture of ball `n` (0 = the cue ball), or null (drawn). */
    ball(n: number): string | null {
        const kind = kindOf(n);
        return this.optionalAsset(kind === 'cue' ? SNOOKER_ART.cueBall : SNOOKER_BALL_ROLES[kind]);
    }

    art(key: 'table' | 'cue'): string | null {
        return this.optionalAsset(SNOOKER_ART[key]);
    }

    createLogic(): SnookerLogic {
        return new SnookerLogic();
    }

    createComponents(): SnookerComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, {
            width: TABLE.width,
            height: TABLE.height,
            radius: 22,
            assets: { background: this.art('table'), color: 0x3a1c10, edge: 0xc9a24b, label: 0x141414 },
        });
        const you = kit.plate('', 176);
        const bot = kit.plate('', 176);
        const power = kit.meter(t.power, t.hint, 280, false);
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            maximizeBoard: true,
            backdrop, title, menu, banner, field, you, bot, power,
            plates: [you, bot],
            replayButton: kit.replayButton(this.config.texts.menu.newGame),
            body: [field, power],
            all: [backdrop, title, menu, you, bot, field, power, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
