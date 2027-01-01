import { BehaviorSubject, distinctUntilChanged, type Observable } from 'rxjs';
import { adUnit, startAds, type AdMob } from '../../../../shared/nativeAds';
import { FREQUENCY_MS } from './GoogleAds';
import { lastAd, markAd } from './HouseBreak';

/** What core asks of the ads of a page (`App.wireAds`), whoever shows them. */
export interface GameAds {
    readonly enabled: boolean;
    /** An ad covers the game now. */
    readonly covering: boolean;
    readonly paused$: Observable<boolean>;
    sound(on: boolean): void;
    /** Before the game; resolves when it may start. */
    preroll(): Promise<void>;
    /** The player begins the next round; `sideOnly`: other people wait, no full-screen ad. */
    next(name: string, sideOnly?: boolean): void;
}

/** An ad is asked for only once somebody really plays. */
const LOAD_AFTER_MS = 15_000;
/** Nothing heard of an ad for this long: the game goes on. */
const LONGEST_MS = 90_000;

/**
 * Full-screen ads of AdMob in the mobile app, at the breaks where the site has Google's (`GoogleAds`): only when one is
 * ready, never more often than there, never before a game (AdMob does not want one where the player has just arrived).
 */
export class NativeAds implements GameAds {
    readonly enabled = true;
    private readonly paused = new BehaviorSubject(false);
    readonly paused$: Observable<boolean> = this.paused.pipe(distinctUntilChanged());
    private ads: AdMob | null = null;
    private ready = false;
    private muted = false;
    private end?: ReturnType<typeof setTimeout>;

    constructor(private readonly loadAfter = LOAD_AFTER_MS, private readonly frequency = FREQUENCY_MS) {}

    get covering(): boolean {
        return this.paused.value;
    }

    sound(on: boolean): void {
        this.muted = !on;
        void this.ads?.setApplicationMuted({ muted: this.muted }).catch(() => undefined);
    }

    async preroll(): Promise<void> {
        setTimeout(() => void this.start(), this.loadAfter);
    }

    next(_name: string, sideOnly = false): void {
        if (sideOnly || !this.ready || this.covering || Date.now() - lastAd() < this.frequency) return;
        this.ready = false;
        markAd();
        this.paused.next(true);
        this.end = setTimeout(() => this.over(), LONGEST_MS);
        this.ads!.showInterstitial().catch(() => this.over());
    }

    private async start(): Promise<void> {
        this.ads = await startAds();
        if (!this.ads) return;
        this.ads.addListener('interstitialAdDismissed', () => this.over());
        this.ads.addListener('interstitialAdFailedToShow', () => this.over());
        this.sound(!this.muted);
        await this.load();
    }

    private async load(): Promise<void> {
        try {
            await this.ads!.prepareInterstitial({ ...adUnit('interstitial'), immersiveMode: true });
            this.ready = true;
        } catch {
            this.ready = false; // none now; the next game asks again
        }
    }

    private over(): void {
        if (!this.covering) return;
        clearTimeout(this.end);
        markAd();
        this.paused.next(false);
        void this.load();
    }
}
