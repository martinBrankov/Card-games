import { ActionBar, Modal, PhysicsField, type PlayerScore, TextPlate, type FieldBleed } from '../../components';
import { GameFactory } from '../base/GameFactory';
import { GOLD, GoldSkin } from '../skins/GoldSkin';
import { PUZZLE_ROLES, PUZZLE_WIDE_ROLES, PuzzleKit, type PuzzleDialogButton } from '../puzzle-kit/PuzzleKit';
import type { PuzzleScreen } from '../puzzle-kit/PuzzleGame';
import { FIELD } from './battlefield';
import { CannonsLogic } from './CannonsLogic';
import type { CannonsConfig } from './config';

export interface CannonsComponents extends PuzzleScreen {
    field: PhysicsField;
    left: PlayerScore;
    wind: TextPlate;
    right: PlayerScore;
    hint: TextPlate;
    tools: ActionBar;
}

/** Pictures of „Канонада“ in the gold pack (`gold/games/cannons/…`, GPT's; without them: drawn). */
export const CANNONS_ART = {
    /** The grass along the ground's top (a strip, repeats left to right) and the earth under it (repeats both ways). */
    ground: 'cannonsGround',
    earth: 'cannonsEarth',
    /** A cannon: its carriage with the wheel (facing right; the right cannon's is mirrored) and its barrel (muzzle to the right). */
    carriage: 'cannonsCarriage',
    barrel: 'cannonsBarrel',
    shell: 'cannonsShell',
    blast: 'cannonsBlast',
    /** The pennants behind the cannons: yours (left) and the other one's. */
    flagLeft: 'cannonsFlagGold',
    flagRight: 'cannonsFlagRed',
} as const;

const TITLE = 'cannonsTitle';
const BACKGROUND = GameFactory.backgroundRole('cannons');
/** The battlefield is clear over the game's background and shows its ground past the screen's sides and down behind the buttons. */
export const CANNONS_BLEED: FieldBleed = { x: 72, top: 16, bottom: 320, fade: 40 };

/** Creates the „Канонада“ screen in the gold skin: the battlefield (physics field), the two cannons' and the wind's plates, the hint line, ← „Огън“ → and „Нова игра“. */
export class CannonsFactory extends GameFactory<CannonsConfig, CannonsComponents, CannonsLogic> {
    protected readonly assetRoles = PUZZLE_ROLES;
    protected readonly optionalAssetRoles = [...PUZZLE_WIDE_ROLES, ...Object.values(CANNONS_ART), TITLE, BACKGROUND];
    private kitCache: PuzzleKit | null = null;

    private get kit(): PuzzleKit {
        this.kitCache ??= new PuzzleKit((type, settings) => this.create(type as never, settings as never) as never, (role) => this.asset(role), this.hasSkin(GOLD, GoldSkin.wideRoles), this.optionalAsset(BACKGROUND));
        return this.kitCache;
    }

    art(key: keyof typeof CANNONS_ART): string | null {
        return this.optionalAsset(CANNONS_ART[key]);
    }

    createLogic(): CannonsLogic {
        return new CannonsLogic();
    }

    createComponents(): CannonsComponents {
        const t = this.config.texts;
        const kit = this.kit;
        const field = this.create(PhysicsField, { width: FIELD.width, height: FIELD.height, surface: false, bleed: CANNONS_BLEED });
        const [left, right] = kit.players(t.you, t.bot, true);
        const wind = kit.betweenPlayers();
        const hint = kit.line('', 360, 26).asHint(t.hint);
        const tools = kit.bar([{ id: 'LEFT', label: t.back }, { id: 'FIRE', label: t.fire, gold: true }, { id: 'RIGHT', label: t.forward }, { id: 'NEW', label: t.newGame, gold: true }], { maxWidth: 330, fontSize: 18 });
        const backdrop = kit.backdrop();
        const title = kit.title(t.title, this.optionalAsset(TITLE));
        const menu = kit.menuButton();
        const banner = kit.banner();
        return {
            backdrop, title, menu, banner, field, left, wind, right, hint, tools,
            plates: [],
            players: [left, wind, right],
            message: hint,
            body: [field, tools],
            all: [backdrop, title, menu, left, wind, right, field, hint, tools, banner],
        };
    }

    dialog(settings: { title: string; message?: string; buttons: PuzzleDialogButton[] }): Modal {
        return this.kit.dialog(settings);
    }
}
