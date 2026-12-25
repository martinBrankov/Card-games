import type { Skin } from '../../../shared/flags';
import { glassStylesValue, makeStyles, parseGlassStyles, type Styles } from '../elements/base/glassStyles';
import { CLASSIC_LOOK, glassLook, type CardTheme, type UiLook } from '../elements/base/look';

export type { CardTheme, UiLook };
/** For the page's HTML controls (playControls), which follow the same glass preset. */
export { cssEffects, dialogWhiteOf, interactions, lightText, rimStrength } from '../elements/base/glassStyles';

/** Where Glass Lab keeps the player's preset. */
const GLASS_KEY = 'gamuko.glassSettings';
/** Games with the glass card-table layout (large suit keys, plates as glass controls). */
const GLASS_CARD_TABLES = ['belot'];

/** The player's glass styles on this device (the default preset when none is saved). */
export function savedGlassStyles(): Styles {
    try {
        return parseGlassStyles(JSON.parse(globalThis.localStorage?.getItem(GLASS_KEY) ?? 'null'));
    } catch {
        return makeStyles();
    }
}

export function saveGlassStyles(styles: Styles): void {
    try {
        globalThis.localStorage?.setItem(GLASS_KEY, JSON.stringify(glassStylesValue(styles)));
    } catch {
        // nowhere to keep it
    }
}

/**
 * The UI material of a play page – decided once, before the game is made, and given to every part
 * through the theme (`theme.look`) and to the game as `host.look`. `skin` is the backoffice's choice for the game
 * (`?skin=` previews another); `table` is the loaded Emerald table, null with another skin or if it could not load.
 */
export function pageLook(gameId: string | null | undefined, table: CardTheme | null, skin: Skin | null = null): UiLook {
    if (table) return { glass: null, table, tableLayout: true };
    if (skin !== 'glass') return { ...CLASSIC_LOOK };
    return { glass: glassLook(savedGlassStyles(), GLASS_CARD_TABLES.includes(gameId ?? '')), table: null, tableLayout: true };
}

/** Mark the page for its CSS (`html[data-skin]`): the HTML controls follow the same look. */
export function markPageLook(look: UiLook): void {
    document.documentElement.dataset.skin = look.glass ? 'glass' : 'classic';
}
