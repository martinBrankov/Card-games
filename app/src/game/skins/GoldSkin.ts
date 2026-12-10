import type { ActionBarItem, BackdropConfig, BannerConfig, ButtonAssets, DeepPartial, SkinAsset } from '../../components';
import { GLASS_ROLES, glassButton, pictureButton, type Slice } from './pictureLooks';

/** 9-slice borders [left, top, right, bottom] in points (the files are @2x: half their pixels). */
export type { Slice };

/** The skin name in pack.json (`"skin": "gold"`). */
export const GOLD = 'gold';

/** Framed button pictures (button-dark / button-gold): a corner holds the rounded frame. */
const BUTTON_SLICE: Slice = [22, 22, 22, 22];
export { GLASS_ROLES };
/** The suit signs on the glass suit buttons: cut out of GPT's suit buttons (`suit-icon-*`, their own colours: gold ♣ ♠, red ♦ ♥). */
export const SUIT_ICON_ROLES = { C: 'suitIconClubs', D: 'suitIconDiamonds', H: 'suitIconHearts', S: 'suitIconSpades' } as const;
/** A suit sign is this share of its button's height. */
const SUIT_ICON = 0.62;
/** Name plate (label@2x, 308 × 79 pt): a rounded end is ≈ 32 pt. */
const NAME_SLICE: Slice = [32, 32, 32, 32];
/** Score plate (scoreboard@2x, 387 × 85 pt): a corner is ≈ 24 pt. */
const SCORE_SLICE: Slice = [24, 24, 24, 24];

export type GoldAvatar = 'player' | 'partner' | 'left' | 'right';
const AVATAR_ROLES: Record<GoldAvatar, string> = { player: 'avatarPlayer', partner: 'avatarPartner', left: 'avatarLeft', right: 'avatarRight' };

/**
 * The gold skin (pack `gold`, the GPT design) for any game: green table in a wooden surround,
 * dark-green buttons with a gold edge (gold ones for the main action), name and score plates,
 * framed portraits, cream serif text. The pack's theme gives the rest (colors, serif font).
 *
 * A factory makes one with its `asset()` and uses it when the pack is of this skin:
 *   `const gold = this.hasSkin(GOLD, GoldSkin.roles) ? new GoldSkin((role) => this.asset(role)) : null;`
 * The pictures are drawn bigger than they are shown, so framed ones are scaled to fit ('fit'):
 * their frames keep their shape and only the middle stretches.
 */
export class GoldSkin {
    /** Roles the skin takes from the pack (games add their own: cardBack, faces, title…). */
    static readonly roles: readonly string[] = ['surround', 'board', 'buttonDark', 'buttonGold', 'label', 'scorePlate', ...Object.values(AVATAR_ROLES), ...Object.values(GLASS_ROLES)];

    /** Landscape table pictures, for games with a wide (desktop) layout: `backdrop({ wide: true })`. */
    static readonly wideRoles: readonly string[] = ['boardWide', 'surroundWide'];

    /** Text on dark plates and buttons. */
    readonly cream = 0xf3e6c4;
    /** Text on gold buttons. */
    readonly darkBrown = 0x2b1a0a;
    /** Text on the main glass button (the selected glass). */
    readonly gilt = 0xffdc8a;
    /** Text on a glass button that cannot be pressed now. */
    readonly muted = 0xa89a7a;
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

    /**
     * A glass button (AT-62): 'dark' = an ordinary action (the plain glass, cream text), 'gold' = the main one
     * (the selected glass with its brighter edge, gold text). Pressed: the darker glass, sunk a little;
     * disabled: the faint glass, muted text. Before AT-62 these were the framed pictures `buttonDark` / `buttonGold`.
     */
    button(kind: 'dark' | 'gold'): DeepPartial<ButtonAssets> {
        return this.glass(kind === 'gold');
    }

    /** The glass looks; `main` = the selected glass. A toggle's off state is the plain glass, its on state the selected one. */
    glass(main = false, content = main ? this.gilt : this.cream): DeepPartial<ButtonAssets> {
        const pictures = { normal: this.asset(GLASS_ROLES.normal), selected: this.asset(GLASS_ROLES.selected), pressed: this.asset(GLASS_ROLES.pressed), disabled: this.asset(GLASS_ROLES.disabled) };
        return glassButton(pictures, main, content, this.muted, this.cream);
    }

    /** A suit button (a bid, a trump): glass with the suit's sign in its own colours (`size` = the button's height). Needs the `SUIT_ICON_ROLES`. */
    suitAction(id: string, suit: keyof typeof SUIT_ICON_ROLES, size: number): ActionBarItem {
        return { id, label: '', icon: this.asset(SUIT_ICON_ROLES[suit]), iconSize: Math.round(size * SUIT_ICON), assets: this.glass(false, 0xffffff) };
    }

    /** The menu button (top left): a square of glass with three bars. */
    menuAction(id = 'MENU'): ActionBarItem {
        return { id, label: '', icon: 'menu', assets: this.button('dark') };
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

    /** A framed portrait from the pack. */
    avatar(who: GoldAvatar): string {
        return this.asset(AVATAR_ROLES[who]);
    }
}
