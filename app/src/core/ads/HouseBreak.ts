import { bramiProducts, chooseGoogle, defaultHouseAds, sponsorText, type HouseAds } from '../../../../shared/houseAds';

/** Time of the last full-screen ad in this tab, Google's or ours: every game opens a new page. */
const LAST_KEY = 'gamuko.adAt';
/** Nobody closes it: the game goes on by itself (people may wait at a table). */
const OPEN_MS = 15_000;

/** Our own full-screen ad, in the places of Google's (`GoogleAds`). */
export interface HousePlace {
    /** The operator's settings have come (or will not). */
    readonly ready: Promise<void>;
    /** Whether this place asks Google first; the share is the one of the lobby (`googlePercent`). */
    asksGoogle(): boolean;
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

    asksGoogle(): boolean {
        return chooseGoogle(this.settings.googlePercent, this.due && this.sites.length > 0);
    }

    googleShown(): void {
        try {
            sessionStorage.setItem(LAST_KEY, String(Date.now()));
        } catch {
            // Without storage every page counts for itself.
        }
    }

    show(): Promise<void> | null {
        const { sites } = this;
        if (!sites.length || !this.due) return null;
        this.googleShown();
        const site = sites[Math.floor(Math.random() * sites.length)];
        const product = site.brami && !site.image ? bramiProducts[Math.floor(Math.random() * bramiProducts.length)] : undefined;
        const { title, action, href } = sponsorText(site, product);
        const photo = product ? new URL('banners/' + product.file, this.lobby).href : site.image;

        const dialog = document.createElement('dialog');
        dialog.className = 'house-break';
        dialog.setAttribute('aria-label', 'Реклама');
        const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, name: string, text = '') => {
            const el = document.createElement(tag);
            el.className = 'house-break-' + name;
            el.textContent = text;
            parent.append(el);
            return el;
        };
        const link = add(dialog, 'a', 'link');
        Object.assign(link, { href, target: '_blank', rel: 'sponsored noopener noreferrer' });
        add(link, 'span', 'badge', 'Реклама');
        if (photo) {
            const img = add(link, 'img', 'photo');
            Object.assign(img, { alt: '', referrerPolicy: 'no-referrer', onerror: () => img.remove(), src: photo });
        }
        add(link, 'strong', 'brand', site.name);
        add(link, 'span', 'title', title);
        add(link, 'span', 'action', action + ' →');
        const close = add(dialog, 'button', 'close', 'Към играта');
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
        try {
            return Date.now() - Number(sessionStorage.getItem(LAST_KEY)) >= this.frequencyMs;
        } catch {
            return true;
        }
    }
}
