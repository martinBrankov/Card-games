import { Modal, PhysicsField, PowerMeter, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BilliardsLogic } from './BilliardsLogic';
import type { BilliardsConfig } from './config';
import { BALLS } from './rules';
import { TABLE } from './table';

export interface BilliardsComponents extends PuzzleScreen {
    field: PhysicsField;
    you: TextPlate;
    bot: TextPlate;
    /** How strong the shot is (the pull of the finger, or Георги's shot); a hint while no one pulls. */
    power: PowerMeter;
}

/** GPT pictures of „Билярд“ in the gold pack (`gold/games/billiards/…`; without them: drawn). */
export const BILLIARDS_BALL_ROLES: readonly string[] = ['billiardsBallCue', ...BALLS.map((n) => `billiardsBall${n}`)];
export const BILLIARDS_ART = { table: 'billiardsTable', cue: 'billiardsCue' } as const;
/**
 * The rolling balls (Martin: „simulate the balls turning“): each numbered ball's flat skin (it runs under the
 * ball as it rolls: its colour, its band, its number in a white circle) and the light of a ball laid over it.
 */
export const BILLIARDS_SKIN_ROLES: readonly string[] = BALLS.map((n) => `billiardsSkin${n}`);
export const BILLIARDS_SHADE = 'billiardsBallShade';

/** The title picture (the name on a walnut plate). */
const TITLE = 'billiardsTitle';
const BACKGROUND = GameFactory.backgroundRole('billiards');

/** Creates the „Билярд“ screen in the gold skin: the table (physics field), the two players and the power meter. */
export class BilliardsFactory extends GameFactory<BilliardsConfig, BilliardsComponents, BilliardsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...BILLIARDS_BALL_ROLES, ...BILLIARDS_SKIN_ROLES, BILLIARDS_SHADE, ...Object.values(BILLIARDS_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The picture of ball `n` (0 = the cue ball), or null (drawn). */
    ball(n: number): string | null {
        return this.optionalAsset(BILLIARDS_BALL_ROLES[n]);
    }

    /** Ball `n`'s rolling skin and the shade over it (n ≥ 1; the cue ball is plain), or null (its picture, not rolling). */
    roll(n: number): { skin: string; shade: string | null } | null {
        const skin = n > 0 ? this.optionalAsset(BILLIARDS_SKIN_ROLES[n - 1]) : null;
        return skin ? { skin, shade: this.optionalAsset(BILLIARDS_SHADE) } : null;
    }

    art(key: keyof typeof BILLIARDS_ART): string | null {
        return this.optionalAsset(BILLIARDS_ART[key]);
    }

    createLogic(): BilliardsLogic {
        return new BilliardsLogic();
    }

    createComponents(): BilliardsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, {
            width: TABLE.width,
            height: TABLE.height,
            radius: 22,
            assets: { background: this.art('table'), color: 0x4a2a14, edge: 0xc9a24b, label: 0x141414 },
        });
        const you = kit.plate('', 176);
        const bot = kit.plate('', 176);
        const power = kit.meter(t.power, t.hint, 244);
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            restartButton: kit.bar([{ id: 'RESTART', label: t.menu.newGame, gold: true }], { maxWidth: 132, height: 46, fontSize: 16 }),
            maximizeBoard: true,
            backdrop, title, menu, banner, field, you, bot, power,
            plates: [you, bot],
            body: [field, power],
            all: [backdrop, title, menu, you, bot, field, power, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
