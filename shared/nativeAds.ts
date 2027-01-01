import units from './admob.json';

/**
 * AdMob in the mobile app (Android, iOS): the plugin `@capacitor-community/admob` of the native shell, asked through
 * Capacitor's bridge, so the pages need no package. AdSense is only for websites. Ids: `admob.json` (now Google's test
 * units; `test` false = real ones). On the site there is no bridge and every call here does nothing.
 */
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
    showBanner(options: object): Promise<void>;
    removeBanner(): Promise<void>;
    addListener(event: string, work: (data: { height: number }) => void): unknown;
}

interface Bridge { getPlatform(): string; Plugins?: { AdMob?: AdMob } }
const bridge = () => (globalThis as { Capacitor?: Bridge }).Capacitor;
const plugin = () => bridge()?.Plugins?.AdMob ?? null;

/** What a request for an ad needs: the unit of this platform. */
export function adUnit(kind: 'interstitial' | 'banner'): { adId: string; isTesting: boolean } {
    return { adId: units[bridge()?.getPlatform() === 'ios' ? 'ios' : 'android'][kind], isTesting: units.test };
}

let starting: Promise<AdMob | null> | null = null;
let consent: Consent | null = null;

async function start(): Promise<AdMob | null> {
    const ads = plugin();
    if (!ads) return null;
    try {
        consent = await ads.requestConsentInfo();
        if (consent.isConsentFormAvailable && consent.status === 'REQUIRED') consent = await ads.showConsentForm();
        if (!consent.canRequestAds) return null;
        if (bridge()!.getPlatform() === 'ios' && (await ads.trackingAuthorizationStatus()).status === 'notDetermined') await ads.requestTrackingAuthorization();
        await ads.initialize();
        return ads;
    } catch (error) {
        console.info('AdMob', error); // without internet, mostly
        return null;
    }
}

/** AdMob, once Google's question about consent (Europe) is answered; null: no ads on this page. */
export const startAds = (): Promise<AdMob | null> => (starting ??= start());

/** The banner at the bottom of the lobby; the page keeps its room. It goes away with the page. */
export async function lobbyBanner(page: HTMLElement): Promise<void> {
    const ads = await startAds();
    if (!ads) return;
    ads.addListener('bannerAdSizeChanged', ({ height }) => (page.style.paddingBottom = height > 0 ? height + 'px' : ''));
    addEventListener('pagehide', () => void noBanner());
    await ads.showBanner({ ...adUnit('banner'), adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0 }).catch((error) => console.info('AdMob banner', error));
}

/** None over a game: a finger there would hit it by mistake. */
export async function noBanner(): Promise<void> {
    await plugin()?.removeBanner().catch(() => undefined);
}

/** „Настройки за реклами“ (`a[data-ad-settings]` in `root`) opens the choice about consent again, where the law asks for it. */
export function nativeAdSettings(root: HTMLElement): void {
    root.addEventListener('click', (event) => {
        if (!(event.target as Element).closest('a[data-ad-settings]') || consent?.privacyOptionsRequirementStatus !== 'REQUIRED') return;
        event.preventDefault();
        void plugin()?.showPrivacyOptionsForm().catch(() => undefined);
    });
}
