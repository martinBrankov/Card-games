import { planAds, type AdPlace, type LobbyAdsConfig } from '../model/ads';
import { bramiProducts, chooseGoogle, type HouseAds } from '../../../shared/houseAds';
import { h } from './dom';
import { HouseAnchor } from './HouseAnchor';
import { sponsorBanner } from './Sponsor';
import type { LobbyPage } from './LobbyPage';

const SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
const TIMEOUT = 8000;

export interface AdsOptions {
    client: string;
    test: boolean;
    /** Google's test ads in the real places (an emulator of the app). */
    testAds?: boolean;
    config: LobbyAdsConfig;
    house: HouseAds;
    allowed: (kind: string) => boolean;
}

export function mountAds(page: LobbyPage, { client, test, testAds, config, house, allowed }: AdsOptions): void {
    const sites = house.sites.filter(site => site.enabled);
    const google = !!client && house.googlePercent > 0;
    let loading: Promise<boolean> | undefined;
    function load() {
        return loading ??= new Promise<boolean>(resolve => {
            const script = h('script', {
                async: true, crossorigin: 'anonymous', src: SCRIPT_URL + '?client=' + encodeURIComponent(client),
                'data-overlays': config.anchor ? 'bottom' : null,
                'data-adtest': testAds ? 'on' : null, 'data-adbreak-test': testAds ? 'on' : null,
            });
            const timer = setTimeout(() => resolve(false), TIMEOUT);
            script.onload = () => { clearTimeout(timer); resolve(true); };
            script.onerror = () => { clearTimeout(timer); resolve(false); };
            document.head.append(script);
        });
    }

    let variant = Math.floor(Math.random() * bramiProducts.length);
    function banner() {
        const site = sites[Math.floor(Math.random() * sites.length)];
        const made = sponsorBanner(site, variant);
        if (site.brami) variant = (variant + 1) % bramiProducts.length;
        return made;
    }
    function local(box: HTMLElement) {
        if (!sites.length) return box.remove();
        box.replaceChildren(banner());
    }

    // Decide once per visible placement. Never replace a filled unit or queue a unit before the script loads.
    async function fill(box: HTMLElement) {
        const slot = config.slots[box.dataset.ad as AdPlace];
        if (!google || !slot || !chooseGoogle(house.googlePercent, sites.length > 0) || !await load()) return local(box);
        const unit = h('ins', { class: 'adsbygoogle', 'data-ad-client': client, 'data-ad-slot': slot, 'data-adtest': testAds ? 'on' : null });
        box.append(unit);
        const observer = new MutationObserver(() => finish(false));
        const timer = setTimeout(() => finish(true), TIMEOUT);
        function finish(expired: boolean) {
            const status = unit.dataset.adStatus;
            if (!expired && !status) return;
            clearTimeout(timer);
            observer.disconnect();
            if (status !== 'filled' && unit.parentElement === box) local(box);
        }
        observer.observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
        try {
            const queue = window as unknown as { adsbygoogle?: object[] };
            (queue.adsbygoogle ??= []).push({});
        } catch { finish(true); }
    }

    const near = new IntersectionObserver(entries => {
        for (const { isIntersecting, target } of entries) {
            if (!isIntersecting) continue;
            near.unobserve(target);
            void fill(target as HTMLElement);
        }
    }, { rootMargin: '300px 0px' });
    for (const { element, spotlight, sections } of page.pages) {
        for (const { place, after } of planAds(sections.map(s => s.category.id), allowed)) {
            if (!test && !sites.length && (!google || !config.slots[place])) continue;
            const box = h('aside', { class: 'ad', 'data-ad': place, 'aria-label': 'Реклама' },
                test && h('span', { class: 'ad-test' }, 'Място за реклама'));
            if (place === 'bottom') element.querySelector('.lobby-foot')!.before(box);
            else (after < 0 ? spotlight.element : sections[after].element).after(box);
            if (!test) near.observe(box);
        }
    }
    // The bar at the bottom of the screen is Google's own; ours takes its place when Google shows none.
    if (!config.anchor) return;
    if (test) {
        if (google) document.body.append(h('aside', { class: 'ad-anchor-test', 'aria-label': 'Реклама' },
            h('span', { class: 'ad-test' }, 'Лента на Google')));
        return;
    }
    const ours = sites.length ? new HouseAnchor({ google: google ? load : null, banner }) : null;
    page.watchTab(tab => {
        const ads = page.pages[0].id === tab || allowed(tab);
        if (ads && google) void load();
        ours?.tab(ads);
    });
}
