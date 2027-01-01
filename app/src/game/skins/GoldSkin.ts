import type { BackdropConfig, BannerConfig, ButtonAssets, DeepPartial, ModalConfig, Settings, SkinAsset } from '../../components';
import { pictureButton, type Slice } from './pictureLooks';

/** What a dialog says. */
export interface GoldDialog {
    title: string;
    message?: string;
    buttons: { label: string; value: string; gold?: boolean }[];
    /** The buttons two in a row. */
    grid?: boolean;
}

/** 9-slice borders [left, top, right, bottom] in points (the files are @2x: half their pixels). */
export type { Slice };

/** The skin name in pack.json (`"skin": "gold"`). */
export const GOLD = 'gold';

/** Framed button pictures (button-dark / button-gold): a corner holds the rounded frame. */
const BUTTON_SLICE: Slice = [22, 22, 22, 22];
/** Name plate (label@2x): preserve the pill ends. */
const NAME_SLICE: Slice = [38, 38, 38, 38];
/** Score plate (scoreboard@2x): a corner is ≈ 24 pt. */
const SCORE_SLICE: Slice = [24, 24, 24, 24];

export type GoldAvatar = 'player' | 'partner' | 'left' | 'right';
const AVATAR_ROLES: Record<GoldAvatar, string> = { player: 'avatarPlayer', partner: 'avatarPartner', left: 'avatarLeft', right: 'avatarRight' };

/**
 * The gold skin (pack `gold`, the GPT design) for any game: green table in a wooden surround,
 * graphite buttons with a silver edge (gold ones for the main action), name and score plates,
 * framed portraits, white text. The pack's theme gives the rest (colors, font).
 *
 * A factory makes one with its `asset()` and uses it when the pack is of this skin:
 *   `const gold = this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;`
 * The pictures are drawn bigger than they are shown, so framed ones are scaled to fit ('fit'):
 * their frames keep their shape and only the middle stretches.
 */
export class GoldSkin {
    /** Roles the skin takes from the pack (games add their own: cardBack, faces, title…). */
    static readonly roles: readonly string[] = ['surround', 'board', 'buttonDark', 'buttonGold', 'label', 'scorePlate', ...Object.values(AVATAR_ROLES)];

    /** Landscape table pictures, for games with a wide (desktop) layout: `backdrop({ wide: true })`. */
    static readonly wideRoles: readonly string[] = ['boardWide', 'surroundWide'];

    /** Text on dark plates and buttons. */
    readonly cream = 0xfafbfc;
    /** Text on gold buttons. */
    readonly darkBrown = 0x19140f;
    /** Ring around whoever is on turn. */
    readonly glow = 0xffd36a;

    constructor(private readonly asset: (role: string) => string) {}

    /**
     * Wooden surround with the green table centered on it. `cover`: the game's own themed background (asset
     * name) over the surround; `table: false` leaves the green table out (a puzzle sits right on its themed
     * background).
     */
    backdrop(options: { wide?: boolean; cover?: string | null; table?: boolean } = {}): Pick<BackdropConfig, 'boardPadding'> & { assets: BackdropConfig['assets'] } {
        const wide = options.wide ?? false;
        const table = options.table ?? true;
        return {
            assets: {
                background: { texture: this.asset('surround') },
                cover: options.cover ?? null,
                board: table ? this.asset('board') : null,
                // landscape table for desktop, only for games that have a wide layout
                boardWide: table && wide ? this.asset('boardWide') : null,
                backgroundWide: wide ? { texture: this.asset('surroundWide') } : null,
            },
            boardPadding: 2,
        };
    }

    /** Never layer a second table over a full-screen scene. */
    cardBackdrop(cover: string | null, wide: boolean) {
        return this.backdrop({ wide, cover, table: !cover });
    }

    /** A framed picture button: 'dark' for ordinary actions, 'gold' for the main one. */
    button(kind: 'dark' | 'gold'): DeepPartial<ButtonAssets> {
        return kind === 'gold' ? this.pictureButton('buttonGold', BUTTON_SLICE, this.darkBrown) : this.pictureButton('buttonDark', BUTTON_SLICE, this.cream);
    }

    /** A button drawn from a picture in every state: pressed sinks a little, disabled fades. Without `slice` the picture is stretched. */
    pictureButton(role: string, slice?: Slice, content = this.cream): DeepPartial<ButtonAssets> {
        return pictureButton(this.asset(role), slice, content);
    }

    /** A framed picture as a background (banners, dialogs), scaled to fit. */
    plate(role = 'buttonDark', slice: Slice = BUTTON_SLICE): SkinAsset {
        return { texture: this.asset(role), slice, scale: 'fit' };
    }

    /** The plate under a player's name. */
    namePlate(): SkinAsset {
        return this.plate('label', NAME_SLICE);
    }

    /** The plate of a score (НИЕ 0 : 0 ТЕ). */
    scorePlate(): SkinAsset {
        return this.plate('scorePlate', SCORE_SLICE);
    }

    /** Messages in the middle of the table. */
    banner(): Pick<BannerConfig, 'font' | 'textColor'> & { assets: BannerConfig['assets'] } {
        const plate = this.plate();
        return { font: 'serif', textColor: this.cream, assets: { info: plate, success: plate, warning: plate, danger: plate } };
    }

    /** Dialogs (menus): dark plate, dark and gold buttons, cream text. */
    dialog() {
        return { dialog: this.plate(), dark: this.button('dark'), gold: this.button('gold'), text: this.cream };
    }

    /** The settings of a `Modal` in that look: every menu and question of the gold games. */
    modal({ title, message = '', buttons, grid = false }: GoldDialog, width = 320): Settings<ModalConfig> {
        const look = this.dialog();
        return {
            texts: { title, message },
            buttons: buttons.map((b) => ({ label: b.label, value: b.value, assets: b.gold ? look.gold : look.dark })),
            buttonLayout: grid ? 'grid' : 'column',
            font: 'serif',
            textColor: look.text,
            dismissValue: 'back',
            width,
            assets: { dialog: look.dialog, dim: 0.6 },
        };
    }

    /** A framed portrait from the pack. */
    avatar(who: GoldAvatar): string {
        return this.asset(AVATAR_ROLES[who]);
    }
}
