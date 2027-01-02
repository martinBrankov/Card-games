import { NATIVE_APP } from './appFiles';
import { bramiProducts, houseAds, sponsorText } from './houseAds';
import { adUnit, startAds } from './nativeAds';
import { liveSetting } from './siteApi';

/**
 * An ad the player asks for, to earn Gamuko Coins: Google's rewarded ad (AdSense for games on the site, AdMob in the
 * app), and one of our own sponsors' where Google has none. `show` must be called by a press of the player.
 */
export interface RewardPage {
    /** The lobby's address, for the sponsors' pictures. */
    lobby: URL;
    /** False: nothing is asked of Google (`?ads=house`, a browser driven by a program). */
    google: boolean;
    /** An ad covers the page, or is over. */
    onCover?(on: boolean): void;
}
type Show = () => Promise<boolean>;

const SCRIPT = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
/** Google says within this time whether it has an ad. */
const OFFER_MS = 6000;
/** So long our own ad stays before it counts as seen. */
const HOUSE_SECONDS = 10;
const LONGEST_MS = 3 * 60_000;

type Queue = { push(call: object): void };
/** Google's queue; its script is added once, by the page's other ads or here. */
function queue(client: string): Queue {
    const page = window as unknown as { adsbygoogle?: Queue };
    page.adsbygoogle ??= [] as object[];
    if (!document.querySelector(`script[src^="${SCRIPT}"]`)) {
        const script = document.createElement('script');
        Object.assign(script, { async: true, crossOrigin: 'anonymous', src: `${SCRIPT}?client=${encodeURIComponent(client)}` });
        script.dataset.adClient = client;
        page.adsbygoogle.push({ preloadAdBreaks: 'on', sound: 'on' });
        document.head.append(script);
    }
    return page.adsbygoogle;
}

/** AdSense: `beforeReward` comes only when there is an ad. */
function adsense(client: string): Promise<Show | null> {
    return new Promise((offer) => {
        const timer = setTimeout(offer, OFFER_MS, null);
        let over: ((seen: boolean) => void) | undefined;
        let seen = false;
        queue(client).push({
            type: 'reward', name: 'coins',
            beforeReward: (start: () => void) => {
                clearTimeout(timer);
                offer(() => new Promise<boolean>((done) => {
                    over = done;
                    start();
                }));
            },
            adViewed: () => { seen = true; },
            adDismissed: () => { seen = false; },
            adBreakDone: () => {
                clearTimeout(timer);
                offer(null);
                over?.(seen);
            },
        });
    });
}

interface RewardPlugin {
    prepareRewardVideoAd(options: object): Promise<unknown>;
    showRewardVideoAd(): Promise<unknown>;
    addListener(event: string, work: () => void): Promise<{ remove(): void }> | { remove(): void };
}
async function admob(): Promise<Show | null> {
    try {
        const ads = (await startAds()) as unknown as RewardPlugin | null;
        if (!ads?.prepareRewardVideoAd) return null; // an older app
        await ads.prepareRewardVideoAd({ ...adUnit('rewarded'), immersiveMode: true });
        return () => new Promise<boolean>((done) => {
            let seen = false;
            const heard = [
                ads.addListener('onRewardedVideoAdReward', () => { seen = true; }),
                ads.addListener('onRewardedVideoAdDismissed', () => end()),
                ads.addListener('onRewardedVideoAdFailedToShow', () => end()),
            ];
            const timer = setTimeout(() => end(), LONGEST_MS);
            function end() {
                clearTimeout(timer);
                for (const one of heard) void Promise.resolve(one).then((l) => l.remove());
                done(seen);
            }
            ads.showRewardVideoAd().catch(() => end());
        });
    } catch {
        return null;
    }
}

const STYLE = `
dialog.reward-ad{box-sizing:border-box;width:min(92vw,440px);max-height:94dvh;padding:0;border:0;overflow:auto;background:none;text-align:center;font:16px/1.35 system-ui}
.reward-ad::backdrop{background:#08080be6}
.reward-ad a{display:grid;justify-items:center;gap:12px;padding:0 0 24px;border-radius:18px;overflow:hidden;background:#f4ebe1;color:#38252d;text-decoration:none}
.reward-ad img{display:block;width:100%;height:min(48vh,320px);object-fit:cover;object-position:78% center}
.reward-ad small{padding-top:12px;letter-spacing:1px;text-transform:uppercase}
.reward-ad strong{padding:0 16px;font:400 26px/1.2 Georgia,serif;overflow-wrap:anywhere}
.reward-ad button{min-height:46px;margin:14px 6px 4px;padding:0 24px;border:1px solid #dbb878;border-radius:24px;background:#17171d;color:#f7e7bd;font:600 16px system-ui;cursor:pointer}
.reward-ad button.gold{background:linear-gradient(#ffdf96,#edb65f);color:#281b0c}
.reward-ad button:focus-visible,.reward-ad a:focus-visible{outline:3px solid #dda436;outline-offset:-3px}`;

/** A sponsor of the lobby for `HOUSE_SECONDS`; null = there is none now. */
async function sponsor(lobby: URL): Promise<Show | null> {
    const live = (await liveSetting('lobby')) as { houseAds?: unknown } | null;
    const sites = houseAds(live?.houseAds).sites.filter((site) => site.enabled);
    if (!sites.length) return null;
    return () => new Promise<boolean>((done) => {
        const site = sites[Math.floor(Math.random() * sites.length)];
        const product = site.brami && !site.image ? bramiProducts[Math.floor(Math.random() * bramiProducts.length)] : undefined;
        const { title, href } = sponsorText(site, product);
        const photo = product ? new URL('banners/' + product.file, lobby).href : site.image;
        const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', props: object = {}) => Object.assign(document.createElement(tag), { textContent: text }, props);
        const dialog = make('dialog', '', { className: 'reward-ad' });
        dialog.setAttribute('aria-label', 'Реклама');
        const link = make('a', '', { href, target: '_blank', rel: 'sponsored noopener noreferrer' });
        if (photo) {
            const img = make('img', '', { alt: '', referrerPolicy: 'no-referrer', src: photo });
            img.onerror = () => img.remove();
            link.append(img);
        }
        link.append(make('small', 'Реклама · ' + site.name), make('strong', title));
        const stop = make('button', 'Откажи', { type: 'button' });
        const take = make('button', '', { type: 'button', className: 'gold', disabled: true });
        dialog.append(make('style', STYLE), link, stop, take);
        let left = HOUSE_SECONDS;
        const tell = () => { take.textContent = left > 0 ? 'Още ' + left + ' сек.' : 'Вземи монетите'; };
        tell();
        // a hidden page does not count
        const timer = setInterval(() => {
            if (document.hidden || left <= 0) return;
            left--;
            tell();
            if (left > 0) return;
            take.disabled = false;
            stop.hidden = true;
        }, 1000);
        stop.onclick = take.onclick = () => dialog.close();
        dialog.onkeydown = (event) => event.stopPropagation();
        dialog.onclose = () => {
            clearInterval(timer);
            dialog.remove();
            done(left <= 0);
        };
        document.body.append(dialog);
        dialog.showModal();
    });
}

/** Gets an ad ready; null = none now. Each is shown once. */
export async function prepareReward({ lobby, google, onCover }: RewardPage): Promise<Show | null> {
    const client = document.querySelector<HTMLMetaElement>('meta[name="google-adsense-account"]')?.content ?? '';
    const show = (google ? await (NATIVE_APP ? admob() : client ? adsense(client) : null) : null) ?? (await sponsor(lobby));
    return show && (async () => {
        onCover?.(true);
        try {
            return await show();
        } finally {
            onCover?.(false);
        }
    });
}
