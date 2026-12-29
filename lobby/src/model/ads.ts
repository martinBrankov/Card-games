/**
 * Where the lobby may show Google's ads (pure; the elements are in view/Ads.ts): under the spotlight (`top`),
 * between two kinds on „Всички“ (`between`) and at the foot of a tab (`bottom`). Never beside a kind without ads (`kids`).
 */

/** A place for an ad unit in the page. The fourth place, the bar at the bottom of the screen, is Google's own (`anchor`). */
export type AdPlace = 'top' | 'between' | 'bottom';

/** `lobby/data/ads.json`. */
export interface LobbyAdsConfig {
    /** The AdSense ad unit (`data-ad-slot`, digits) of each place; empty = house only. */
    slots: Record<AdPlace, string>;
    /** Google's anchor ad at the bottom of the screen (`data-overlays`); it needs no ad unit. */
    anchor: boolean;
}

/** One ad: after the section with index `after` (-1 = under the spotlight). */
export interface PlannedAd {
    place: AdPlace;
    after: number;
}

/** At most this many ads between the kinds of „Всички“ … */
const MAX_BETWEEN = 2;
/** … with at least this many kinds from one to the next. */
const BETWEEN_STEP = 2;

/** The ads of a tab that shows `kinds` in this order; `allowed` = whether a kind may have ads beside it. */
export function planAds(kinds: readonly string[], allowed: (kind: string) => boolean): PlannedAd[] {
    const plan: PlannedAd[] = [];
    if (!kinds.length) return plan;
    if (allowed(kinds[0])) plan.push({ place: 'top', after: -1 });
    let last = -BETWEEN_STEP;
    let count = 0;
    for (let i = 0; i < kinds.length - 1 && count < MAX_BETWEEN; i++) {
        if (i - last < BETWEEN_STEP || !allowed(kinds[i]) || !allowed(kinds[i + 1])) continue;
        plan.push({ place: 'between', after: i });
        last = i;
        count++;
    }
    if (allowed(kinds[kinds.length - 1])) plan.push({ place: 'bottom', after: kinds.length - 1 });
    return plan;
}

export type AdsMode = 'off' | 'live' | 'test' | 'house';

/**
 * `?ads=off` none; `?ads=test` marked boxes in every place, without a request to Google; a browser driven by a
 * program none (Google counts it as invalid traffic). `client` = the publisher id, `allowed` = the flag `ads`.
 */
export function adsMode(search: string, { allowed, client, automated }: { allowed: boolean; client: string; automated: boolean }): AdsMode {
    const asked = new URLSearchParams(search).get('ads');
    if (!allowed || asked === 'off') return 'off';
    if (asked === 'test') return 'test';
    if (asked === 'house') return 'house';
    if (automated) return 'off';
    return client ? 'live' : 'house';
}
