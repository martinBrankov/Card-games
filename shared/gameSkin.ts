import { isSkin, type Skin } from './flags';

/**
 * The skin asked for in the address, to look at one without changing the backoffice's choice: `?skin=emerald|glass|classic`
 * (`?table=original`: the classic one). Null = the skin of the backoffice.
 */
export function previewSkin(params = new URLSearchParams(location.search)): Skin | null {
    const skin = params.get('skin');
    if (isSkin(skin)) return skin;
    return params.get('table') === 'original' ? 'classic' : null;
}
