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
