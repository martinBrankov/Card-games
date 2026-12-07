import { ActionBar, Modal, PhysicsField, TextPlate } from '../../components';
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
    power: ActionBar;
    shoot: ActionBar;
}

/** GPT pictures of „Билярд“ in the gold pack (`gold/games/billiards/…`; without them: drawn). */
export const BILLIARDS_BALL_ROLES: readonly string[] = ['billiardsBallCue', ...BALLS.map((n) => `billiardsBall${n}`)];
export const BILLIARDS_ART = { table: 'billiardsTable', cue: 'billiardsCue' } as const;

/** The title picture (the name on a walnut plate). */
const TITLE = 'billiardsTitle';
const BACKGROUND = GameFactory.backgroundRole('billiards');

/** Creates the „Билярд“ screen in the gold skin: the table (physics field), the two players, power and the shot button. */
export class BilliardsFactory extends GameFactory<BilliardsConfig, BilliardsComponents, BilliardsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...BILLIARDS_BALL_ROLES, ...Object.values(BILLIARDS_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    /** The picture of ball `n` (0 = the cue ball), or null (drawn). */
    ball(n: number): string | null {
        return this.optionalAsset(BILLIARDS_BALL_ROLES[n]);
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
        const power = kit.bar(
            [
                { id: 'DOWN', label: '−' },
                { id: 'POWER', label: t.power },
                { id: 'UP', label: '+' },
            ],
            { maxWidth: 260, height: 40, fontSize: 15 },
        );
        const shoot = kit.bar([{ id: 'SHOOT', label: t.shoot, gold: true }], { maxWidth: 220, height: 44, fontSize: 17 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, you, bot, power, shoot,
            plates: [you, bot],
            body: [field, power, shoot],
            all: [backdrop, title, menu, you, bot, field, power, shoot, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
