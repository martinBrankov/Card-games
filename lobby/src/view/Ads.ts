/**
 * Google's ads in the lobby: ad units in the places of `model/ads.ts` and Google's own anchor ad at the bottom of
 * the screen. A unit is asked for only when its place comes near the screen, so the tabs beside the one on screen
 * load nothing. The anchor is Google's (`data-overlays`): AdSense does not allow a unit of ours to stick on a phone.
 * Its script is not loaded while the tab on screen is one without ads (`kids`).
 */
import { planAds, type AdPlace, type LobbyAdsConfig } from '../model/ads';
import { h } from './dom';
import type { LobbyPage } from './LobbyPage';

const SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
/** How far below the screen a place already asks for its ad. */
const AHEAD = '300px 0px';

export interface AdsOptions {
    client: string;
    /** Marked boxes instead of Google's ads (`?ads=test`). */
    test: boolean;
    config: LobbyAdsConfig;
    /** Whether a kind of games may have ads beside it. */
    allowed: (kind: string) => boolean;
}

export function mountAds(page: LobbyPage, { client, test, config, allowed }: AdsOptions): void {
    const boxes: HTMLElement[] = [];
    let loading = false;
    const load = () => {
        if (loading) return;
        loading = true;
        const script = h('script', {
            async: true, crossorigin: 'anonymous', src: `${SCRIPT_URL}?client=${encodeURIComponent(client)}`,
            'data-overlays': config.anchor ? 'bottom' : null,
        });
        // an ad blocker or no network: no empty places
        script.onerror = () => boxes.forEach((box) => box.remove());
        document.head.append(script);
    };
    const fill = (box: HTMLElement) => {
        // made only now: Google's queue gives each call the first unit in the page without an ad
        box.append(h('ins', { class: 'adsbygoogle', 'data-ad-client': client, 'data-ad-slot': config.slots[box.dataset.ad as AdPlace] }));
        const queue = window as unknown as { adsbygoogle?: object[] };
        (queue.adsbygoogle ??= []).push({});
        load();
    };
    const near = new IntersectionObserver((entries) => {
        for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            near.unobserve(target);
            fill(target as HTMLElement);
        }
    }, { rootMargin: AHEAD });

    for (const { element, spotlight, sections } of page.pages) {
        for (const { place, after } of planAds(sections.map((s) => s.category.id), allowed)) {
            if (!test && !config.slots[place]) continue;
            const box = h('aside', { class: 'ad', 'data-ad': place, 'aria-label': 'Реклама' }, test && h('span', { class: 'ad-test' }, 'Място за реклама'));
            const before = after < 0 ? spotlight.element : sections[after].element;
            if (place === 'bottom') element.querySelector('.lobby-foot')!.before(box);
            else before.after(box);
            boxes.push(box);
            if (!test) near.observe(box);
        }
    }
    if (!config.anchor) return;
    if (test) document.body.append(h('aside', { class: 'ad-anchor-test', 'aria-label': 'Реклама' }, h('span', { class: 'ad-test' }, 'Лента на Google')));
    const isKind = (tab: string) => page.pages[0].id !== tab;
    page.watchTab((tab) => {
        if (!test && (!isKind(tab) || allowed(tab))) load();
    });
}
