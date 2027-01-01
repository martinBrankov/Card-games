import { adPrepared, prepareBreak, startAds, type AdMob } from '../../../../shared/nativeAds';
import { FREQUENCY_MS, GoogleAds } from './GoogleAds';
import { lastAd } from './HouseBreak';

/** A game does not wait longer than this for an ad that is not on the phone yet. */
const PREPARE_MS = 5000;
/** Nothing heard of an ad for this long: the game goes on. */
const LONGEST_MS = 90_000;

/**
 * The ads of the site in the mobile app: the same places, rules, time between two ads, sponsors and side slot
 * (`GoogleAds`). Only Google's full-screen ads come from AdMob instead of AdSense: in an app Google allows no others.
 */
export class NativeAds extends GoogleAds {
    private ads: Promise<AdMob | null> | null = null;
    private muted = false;
    private over?: (shown: boolean) => void;
    /** Time between two of Google's; `GoogleAds` leaves that to AdSense. */
    frequencyMs = FREQUENCY_MS;
    prepareMs = PREPARE_MS;

    override sound(on: boolean): void {
        this.muted = !on;
        void this.ads?.then((ads) => ads?.setApplicationMuted({ muted: this.muted })).catch(() => undefined);
    }

    protected override async googlePreroll(): Promise<boolean> {
        if (this.tooSoon()) return true;
        const ready = await Promise.race([this.prepare(), new Promise<boolean>((done) => setTimeout(done, this.prepareMs, false))]);
        return ready && this.cover();
    }

    protected override googleNext(_name: string, instead: () => void): void {
        if (this.tooSoon()) return;
        if (!adPrepared()) {
            void this.prepare();
            return instead();
        }
        void this.cover().then((shown) => !shown && instead());
    }

    private tooSoon(): boolean {
        return Date.now() - lastAd() < this.frequencyMs;
    }

    private start(): Promise<AdMob | null> {
        return (this.ads ??= startAds().then((ads) => {
            ads?.addListener('interstitialAdDismissed', () => this.over?.(true));
            ads?.addListener('interstitialAdFailedToShow', () => this.over?.(false));
            void ads?.setApplicationMuted({ muted: this.muted }).catch(() => undefined);
            return ads;
        }));
    }

    private async prepare(): Promise<boolean> {
        return !!(await this.start()) && prepareBreak();
    }

    /** Shows the prepared ad; resolves when the game goes on, false = none was shown. */
    private async cover(): Promise<boolean> {
        this.paused.next(true);
        const ads = await this.start();
        const shown = await new Promise<boolean>((done) => {
            const timer = setTimeout(done, LONGEST_MS, true);
            this.over = (value) => (clearTimeout(timer), done(value));
            if (ads) ads.showInterstitial().catch(() => this.over?.(false));
            else this.over(false);
        });
        this.over = undefined;
        adPrepared(false);
        if (shown) this.house?.googleShown();
        this.paused.next(false);
        void this.prepare();
        return shown;
    }
}
