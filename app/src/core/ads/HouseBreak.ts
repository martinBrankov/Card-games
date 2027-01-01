import { bramiProducts, chooseGoogle, defaultHouseAds, sponsorText, type HouseAds } from '../../../../shared/houseAds';

/** Time of the last full-screen ad in this tab, Google's or ours: every game opens a new page. */
const LAST_KEY = 'gamuko.adAt';
/** Nobody closes it: the game goes on by itself (people may wait at a table). */
const OPEN_MS = 15_000;

/** When the last full-screen ad was, whoever showed it (ms; 0 = none in this tab). */
export function lastAd(): number {
    try {
        return Number(sessionStorage.getItem(LAST_KEY));
    } catch {
        return 0;
    }
}

export function markAd(): void {
    try {
        sessionStorage.setItem(LAST_KEY, String(Date.now()));
    } catch {
        // Without storage every page counts for itself.
    }
}

/** Our own full-screen ad, in the places of Google's (`GoogleAds`). */
export interface HousePlace {
    /** The operator's settings have come (or will not). */
    readonly ready: Promise<void>;
    /**
     * Whether a place asks Google first; the share is the one of the lobby (`googlePercent`).
     * `fullScreen`: ours may be too soon after the last one, then Google is asked.
     */
    asksGoogle(fullScreen?: boolean): boolean;
    /** A full-screen ad of Google's was shown: ours keeps its distance from it. */
    googleShown(): void;
    /** Shows our ad and resolves when it is closed; null = none now (too soon, or no active sponsor). */
    show(): Promise<void> | null;
}

/**
 * Shows a sponsor of the lobby (`houseAds` of the lobby's live settings) over the game when Google has no ad.
 * Never more often than `frequency`; a game of the lobby and its next levels count together.
 */
export class HouseBreak implements HousePlace {
    readonly ready: Promise<void>;
    private settings: HouseAds = defaultHouseAds();

    constructor(settings: Promise<HouseAds>, private readonly lobby: URL, private readonly frequencyMs: number) {
        this.ready = settings.then((value) => void (this.settings = value), () => undefined);
    }

    asksGoogle(fullScreen = true): boolean {
        return chooseGoogle(this.settings.googlePercent, (this.due || !fullScreen) && this.sites.length > 0);
    }

    googleShown(): void {
        markAd();
    }

    /** An ad of one of the sponsors, its parts with the classes `<name>-badge`, `-photo`, `-brand`, `-title`, `-action`; null = no active one. */
    link(name: string, previous = ''): HTMLAnchorElement | null {
        const { sites } = this;
        if (!sites.length) return null;
        const alternatives = sites.filter((item) => item.url !== previous);
        const pool = alternatives.length ? alternatives : sites;
        const site = pool[Math.floor(Math.random() * pool.length)];
        const products = bramiProducts.filter((item) => item.file !== previous);
        const product = site.brami && !site.image ? products[Math.floor(Math.random() * products.length)] : undefined;
        const { title, action, href } = sponsorText(site, product);
        const photo = product ? new URL('banners/' + product.file, this.lobby).href : site.image;
        const link = document.createElement('a');
        link.dataset.creative = product?.file ?? site.url;
        Object.assign(link, { className: name + '-link', href, target: '_blank', rel: 'sponsored noopener noreferrer' });
        const add = <K extends keyof HTMLElementTagNameMap>(tag: K, part: string, text = '') => {
            const el = document.createElement(tag);
            el.className = name + '-' + part;
            el.textContent = text;
            link.append(el);
            return el;
        };
        add('span', 'badge', 'Реклама');
        if (photo) {
            const img = add('img', 'photo');
            Object.assign(img, { alt: '', referrerPolicy: 'no-referrer', onerror: () => img.remove(), src: photo });
        }
        add('strong', 'brand', site.name);
        add('span', 'title', title);
        add('span', 'action', action + ' →');
        return link;
    }

    show(): Promise<void> | null {
        const link = this.due ? this.link('house-break') : null;
        if (!link) return null;
        this.googleShown();
        const dialog = document.createElement('dialog');
        dialog.className = 'house-break';
        dialog.setAttribute('aria-label', 'Реклама');
        const close = document.createElement('button');
        close.className = 'house-break-close';
        close.textContent = 'Към играта';
        dialog.append(link, close);
        close.type = 'button';
        close.autofocus = true;

        return new Promise((resolve) => {
            const timer = setTimeout(() => dialog.close(), OPEN_MS);
            dialog.onclose = () => {
                clearTimeout(timer);
                dialog.remove();
                resolve();
            };
            close.onclick = link.onclick = () => dialog.close();
            document.body.append(dialog);
            dialog.showModal();
        });
    }

    private get sites() {
        return this.settings.sites.filter((site) => site.enabled);
    }

    private get due(): boolean {
        return Date.now() - lastAd() >= this.frequencyMs;
    }
}
