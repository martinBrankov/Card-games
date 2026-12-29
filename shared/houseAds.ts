/** Per-operator lobby settings. Only plain text and HTTPS links, never HTML or scripts. */
export interface Sponsor {
    name: string;
    url: string;
    title: string;
    action: string;
    image?: string;
    enabled: boolean;
    brami?: boolean;
}

export interface HouseAds {
    googlePercent: number;
    sites: Sponsor[];
}

export function defaultHouseAds(): HouseAds {
    return {
        googlePercent: 90,
        sites: [{
            name: 'Brami', url: 'https://www.brami.shop/', title: 'Козметика с шафран',
            action: 'Виж продуктите', enabled: true, brami: true,
        }],
    };
}

export function httpsLink(input: unknown): input is string {
    if (typeof input !== 'string' || input.length > 1024 || !/^https:\/\//i.test(input)) return false;
    try {
        const url = new URL(input);
        return url.protocol === 'https:' && !url.username && !url.password;
    } catch { return false; }
}

function text(value: unknown, limit: number) {
    return typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
}

export function validHouseAds(input: unknown): input is HouseAds {
    const data = input as HouseAds;
    return !!data && Number.isInteger(data.googlePercent) && data.googlePercent >= 0 && data.googlePercent <= 100
        && Array.isArray(data.sites) && data.sites.every(site =>
            site && text(site.name, 40) && text(site.title, 64) && text(site.action, 24)
            && httpsLink(site.url) && (site.image === undefined || httpsLink(site.image))
            && typeof site.enabled === 'boolean' && (site.brami === undefined || typeof site.brami === 'boolean'));
}

export function houseAds(value: unknown): HouseAds {
    if (value === undefined) return defaultHouseAds();
    return validHouseAds(value) ? structuredClone(value) : { googlePercent: 100, sites: [] };
}

export function chooseGoogle(percent: number, hasSponsors: boolean, draw = Math.random()): boolean {
    return percent > 0 && (!hasSponsors || draw * 100 < percent);
}

/** Brami's products: the pictures are `lobby/banners/<file>`, listed in the lobby's build as `banner` and `shape`. */
export const bramiProducts = [
    { name: 'Крем за лице', detail: 'с шафран', banner: 'brami', shape: 'square', file: 'brami-square.jpg', slug: 'krem-za-litse-s-shafran' },
    { name: 'Шампоан', detail: 'с шафран', banner: 'brami', shape: 'wide', file: 'brami-wide.jpg', slug: 'shampoan-s-shafran' },
    { name: 'Лосион за тяло', detail: 'с шафран', banner: 'brami-lotion', shape: 'wide', file: 'brami-lotion-wide.jpg', slug: 'krem-losion-za-tyalo-s-shafran' },
    { name: 'Душ гел', detail: 'за мъже', banner: 'brami-shower', shape: 'wide', file: 'brami-shower-wide.jpg', slug: 'dush-gel-za-kosa-i-tyalo-za-mazhe' },
] as const;

/** What a sponsor's ad says and opens, with `product` in place of the general texts the operator left as they were. */
export function sponsorText(site: Sponsor, product?: (typeof bramiProducts)[number]) {
    const own = product && site.title === 'Козметика с шафран';
    return {
        product: own ? product : undefined,
        title: own ? product.name + ' ' + product.detail : site.title,
        href: product && site.url === 'https://www.brami.shop/' ? site.url + 'produkti/' + product.slug : site.url,
        action: product && site.action === 'Виж продуктите' ? 'Виж продукта' : site.action,
    };
}
