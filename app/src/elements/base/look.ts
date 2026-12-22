import type { FillGradient, Texture } from 'pixi.js';
import { dialogWhiteOf, makeStyles, presetOf, type Look, type Styles } from './glassStyles';

/** The colours of an Emerald table (one per group of games). */
export interface Palette {
    light: string;
    mid: string;
    dark: string;
    /** The dialog's gradient stops, top to bottom. */
    dialog: readonly number[];
    panel: number;
    /** The game keeps its own background pictures; the table gives the interface only (board games). */
    ownBackground?: boolean;
    adventure?: boolean;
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
    mark: Texture;
    icons: Map<string, Texture>;
    /** The page's own buttons, offered again in the game's menus. */
    navigation?: {
        fullscreenLabel: () => string;
        sound?: { label: () => string; toggle: () => void };
        pause?: () => void;
        fullscreen: () => void;
        home: () => void;
        /** The page's words for the menu's first item and the way back to the lobby. */
        resumeLabel: string;
        homeLabel: string;
    };
    dialog: FillGradient;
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
}

/** The pack's own pictures, no glass, no table. */
export const CLASSIC_LOOK: UiLook = { glass: null, table: null };

/** A glass look from the player's styles. */
export function glassLook(styles: Styles, cardTable = false): GlassLook {
    const preset = presetOf(styles);
    return { styles, preset, dialogWhite: dialogWhiteOf(preset), ink: parseInt(preset.text.slice(1), 16), cardTable };
}

/** The default glass preset (what a player gets before saving one in Glass Lab). */
export const DEFAULT_GLASS: GlassLook = glassLook(makeStyles());
