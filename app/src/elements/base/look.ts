import type { FillGradient, Texture } from 'pixi.js';
import { dialogWhiteOf, makeStyles, presetOf, type Look, type Styles } from './glassStyles';

/** The colours of an Emerald table. */
export interface Colours {
    light: string;
    mid: string;
    dark: string;
    /** The dialog's gradient stops, top to bottom. */
    dialog: readonly number[];
    panel: number;
    /** The 3D adventures' menus in this colour (night, accent, button light, button dark) instead of each world's own. */
    world?: readonly [number, number, number, number];
}

/** The colours of a game and what of the table it takes. */
export interface Palette extends Colours {
    /** The game keeps its own background pictures; the table gives the interface only (board games). */
    ownBackground?: boolean;
    /** The look of the 3D adventures: a floating title, pictures in the menus, round buttons in gold rims. */
    adventure?: boolean;
    /** A pause button in the top right corner (the 3D adventures); the other games have the sound there. */
    pauses?: boolean;
}

/** The games of this palette keep their own background pictures under the theme (the board games). */
export const keepsBackground = (palette: Palette) => palette.ownBackground === true;

/** The Emerald table of a page: its palette and the pictures drawn for it (deck, felt, portraits, crest, icons). */
export interface CardTheme {
    palette: Palette;
    felt: Texture;
    deck: Map<string, Texture>;
    portraits: Map<string, Texture>;
    title: HTMLCanvasElement;
    /** Vertical centre of the lettering as a fraction of the full crest artwork. */
    titleCenterY?: number;
    mark: Texture;
    icons: Map<string, Texture>;
    dialog: FillGradient;
    /** Illustration, highlight and button finish for the current 3D world. */
    adventure?: { panorama?: Texture; accent: number; action: FillGradient };
}

/** The page's own buttons that left the top bar (full screen, the lobby), offered again in the game's menus. */
export interface PageNavigation {
    share?: () => void;
    fullscreenLabel: () => string;
    sound?: { label: () => string; toggle: () => void };
    pause?: () => void;
    fullscreen: () => void;
    home: () => void;
    /** The page's words for the menu's first item and the way back to the lobby. */
    resumeLabel: string;
    homeLabel: string;
}

/** Frosted glass controls: the twelve looks of the player's preset and what is derived from it. */
export interface GlassLook {
    readonly styles: Styles;
    /** The resting look (`styles.active.normal`): panes, captions, dialogs are keyed to it. */
    readonly preset: Look;
    /** How white a dialog pane is (a reading surface needs more contrast than a button). */
    readonly dialogWhite: number;
    /** The caption colour of the preset as a number. */
    readonly ink: number;
    /** The glass card-table layout (Belot's): name plates as glass controls, large suit keys. */
    readonly cardTable: boolean;
}

/**
 * The UI material the page chose, for every part through the theme (`theme.look`):
 * classic (the asset pack's own pictures), frosted glass (`glass`), the Emerald table (`table`).
 * Glass and the table never come together: the table has its own controls.
 */
export interface UiLook {
    readonly glass: GlassLook | null;
    readonly table: CardTheme | null;
    /**
     * The Emerald table's geometry – adaptive hands of bigger cards, round header buttons, the menu with the lobby in
     * it – with the Emerald table and with glass (Martin, 23.12.2026: the glass variant matches the new interface's
     * positions and sizes); the classic look keeps its own.
     */
    readonly tableLayout: boolean;
    /** The page's buttons that moved into the game's menus (set by the page with the table layout). */
    navigation?: PageNavigation;
}

/** The pack's own pictures, no glass, no table. */
export const CLASSIC_LOOK: UiLook = { glass: null, table: null, tableLayout: false };

/** A glass look from the player's styles. */
export function glassLook(styles: Styles, cardTable = false): GlassLook {
    const preset = presetOf(styles);
    return { styles, preset, dialogWhite: dialogWhiteOf(preset), ink: parseInt(preset.text.slice(1), 16), cardTable };
}

/** The default glass preset (what a player gets before saving one in Glass Lab). */
export const DEFAULT_GLASS: GlassLook = glassLook(makeStyles());

/** How much of a control's white a button keeps on a glass pane (a dialog): clear glass on frosted glass. */
const PANE_WHITE = 0.22;
const panes = new WeakMap<GlassLook, GlassLook>();
/**
 * The look of buttons that sit on a glass pane (dialogs, menus): the pane is already frosted and white, so a button
 * with the full white turns into a milky slab (Martin, 23.12.2026). They keep the rim and a little white.
 */
export function onPane(glass: GlassLook): GlassLook {
    let pane = panes.get(glass);
    if (!pane) {
        const styles = Object.fromEntries(Object.entries(glass.styles).map(([mode, states]) =>
            [mode, Object.fromEntries(Object.entries(states).map(([state, look]) => [state, { ...look, white: Math.round(look.white * PANE_WHITE) }]))])) as unknown as Styles;
        pane = { ...glassLook(styles, glass.cardTable), ink: glass.ink };
        panes.set(glass, pane);
    }
    return pane;
}
