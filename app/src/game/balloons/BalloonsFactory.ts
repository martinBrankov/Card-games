import { ActionBar, BalloonSky, Modal, TextPlate } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { KIDS_STAR, starPlate } from '../kids-kit/KidsKit';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { BalloonsLogic } from './BalloonsLogic';
import type { BalloonsConfig } from './config';
import { COLORS } from './rules';

export interface BalloonsComponents extends PuzzleScreen {
    sky: BalloonSky;
    stars: TextPlate;
    hint: TextPlate;
    tools: ActionBar;
}

const DRAWN: Record<(typeof COLORS)[number], number> = { red: 0xe53935, yellow: 0xfdd835, green: 0x43a047, blue: 0x1e88e5, purple: 0x8e24aa, orange: 0xfb8c00 };
/** The balloons (`gold/games/balloons/<colour>`) and the sky of the field. */
export const BALLOON_ROLES: Record<string, string> = Object.fromEntries(COLORS.map((c) => [c, `balloons${c[0].toUpperCase()}${c.slice(1)}`]));
const SKY = 'balloonsSky';
const TITLE = 'balloonsTitle';
const BACKGROUND = GameFactory.backgroundRole('balloons');

/** Creates the „Балони“ screen in the gold skin: the sky with the balloons, the stars won and a restart button. */
export class BalloonsFactory extends GameFactory<BalloonsConfig, BalloonsComponents, BalloonsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(BALLOON_ROLES), SKY, KIDS_STAR, TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    createLogic(): BalloonsLogic {
        return new BalloonsLogic();
    }

    createComponents(): BalloonsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const kinds = Object.fromEntries(COLORS.map((c) => [c, { color: DRAWN[c], image: this.optionalAsset(BALLOON_ROLES[c]) }]));
        const sky = this.create(BalloonSky, { width: 360, height: 470, assets: { kinds, skyImage: this.optionalAsset(SKY) } });
        const stars = starPlate((type, settings) => this.create(type as never, settings as never) as never, kit, this.optionalAsset(KIDS_STAR));
        const hint = kit.line(t.hints.any, 340, 22).asHint();
        const tools = kit.bar([{ id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 240, fontSize: 16 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, sky, stars, hint, tools,
            plates: [stars],
            body: [sky, hint, tools],
            all: [backdrop, title, menu, stars, sky, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
