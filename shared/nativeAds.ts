import units from './admob.json';

/**
 * The mobile app (Android, iOS) shows the site's own ads: its screen is registered with Google's SDK, which is how Google
 * allows AdSense in an app. Only the full-screen ads of the games are AdMob's: the plugin `@capacitor-community/admob`
 * of the native shell, asked through Capacitor's bridge, so the pages need no package. Ids: `admob.json` (now Google's
 * test units; `test` false = real ones). On the site there is no bridge and every call here does nothing.
 */

/** An emulator (our checks): the real places with Google's test ads, so nobody's views are counted. */
export const TEST_ADS = typeof navigator !== 'undefined' && / GamukoTest\b/.test(navigator.userAgent ?? '');

type Consent = { status: string; isConsentFormAvailable?: boolean; canRequestAds: boolean; privacyOptionsRequirementStatus?: string };

export interface AdMob {
    requestConsentInfo(): Promise<Consent>;
    showConsentForm(): Promise<Consent>;
    showPrivacyOptionsForm(): Promise<void>;
    trackingAuthorizationStatus(): Promise<{ status: string }>;
    requestTrackingAuthorization(): Promise<void>;
    initialize(options?: object): Promise<void>;
    setApplicationMuted(options: { muted: boolean }): Promise<void>;
    prepareInterstitial(options: object): Promise<unknown>;
    showInterstitial(): Promise<unknown>;
    addListener(event: string, work: () => void): unknown;
}

interface Bridge { getPlatform(): string; Plugins?: { AdMob?: AdMob } }
const bridge = () => (globalThis as { Capacitor?: Bridge }).Capacitor;
const plugin = () => bridge()?.Plugins?.AdMob ?? null;

/** What a request for an ad needs: the unit of this platform. */
export function adUnit(kind: 'interstitial' | 'rewarded'): { adId: string; isTesting: boolean } {
    return { adId: units[bridge()?.getPlatform() === 'ios' ? 'ios' : 'android'][kind], isTesting: units.test };
}

let starting: Promise<AdMob | null> | null = null;
let consent: Consent | null = null;

async function start(): Promise<AdMob | null> {
    const ads = plugin();
    if (!ads) return null;
    const ios = bridge()!.getPlatform() === 'ios';
    try {
        // Google's test app for iPhone has a message of its own, in English: with its ids nobody is asked
        if (ios && (units.test || TEST_ADS)) {
            await ads.initialize();
            return ads;
        }
        consent = await ads.requestConsentInfo();
        if (consent.isConsentFormAvailable && consent.status === 'REQUIRED') consent = await ads.showConsentForm();
        if (!consent.canRequestAds) return null;
        if (ios && (await ads.trackingAuthorizationStatus()).status === 'notDetermined') await ads.requestTrackingAuthorization();
        await ads.initialize();
        return ads;
    } catch (error) {
        console.info('AdMob', error); // without internet, mostly
        return null;
    }
}

/** AdMob, once Google's question about consent (Europe) is answered; null: no ads on this page. */
export const startAds = (): Promise<AdMob | null> => (starting ??= start());

/** The prepared ad stays in the native part while the pages change; Google keeps one good for an hour. */
const PREPARED = 'gamuko.adPrepared';
const GOOD_MS = 55 * 60_000;

/** Whether a full-screen ad waits on the phone; with `now` it is noted. */
export function adPrepared(now?: boolean): boolean {
    try {
        if (now !== undefined) sessionStorage.setItem(PREPARED, String(now ? Date.now() : 0));
        return Date.now() - Number(sessionStorage.getItem(PREPARED)) < GOOD_MS;
    } catch {
        return false;
    }
}

let preparing: Promise<boolean> | null = null;

/** Gets a full-screen ad ready for the next break, if none is: the lobby does it for the game about to be opened. */
export function prepareBreak(): Promise<boolean> {
    return (preparing ??= (async () => {
        if (adPrepared()) return true;
        try {
            const ads = await startAds();
            if (!ads) return false;
            await ads.prepareInterstitial({ ...adUnit('interstitial'), immersiveMode: true });
            return adPrepared(true);
        } catch {
            return false; // none now; the next break asks again
        }
    })().finally(() => (preparing = null)));
}

/** „Настройки за реклами“ (`a[data-ad-settings]` in `root`) opens the choice about consent again, where the law asks for it. */
export function nativeAdSettings(root: HTMLElement): void {
    root.addEventListener('click', (event) => {
        if (!(event.target as Element).closest('a[data-ad-settings]') || consent?.privacyOptionsRequirementStatus !== 'REQUIRED') return;
        event.preventDefault();
        void plugin()?.showPrivacyOptionsForm().catch(() => undefined);
    });
}
