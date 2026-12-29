import { BehaviorSubject, distinctUntilChanged, type Observable } from 'rxjs';
import settings from './ads.json';

/** Where Google may show a full-screen ad. */
export interface AdPlacements {
    /** Before a game starts, on the way from the lobby into it (Google's `preroll`). */
    preroll: boolean;
    /** When the player begins the next round – the next level or hand, „Нова игра“, „Отначало“ (`roundBreaks.ts`; Google's `next`). */
    next: boolean;
}

/** `ads.json`: the AdSense account and where its ads may show. */
export interface GoogleAdsConfig {
    /** AdSense publisher id `ca-pub-…`. Empty = no ads: nothing is loaded from Google. */
    client: string;
    /** Google's test ads (`data-adbreak-test`): the placements work before the account is approved; nothing is earned. */
    test: boolean;
    /** Wished time between two ads (`data-ad-frequency-hint`, e.g. "120s"). Google decides, never more often than every 30 s. */
    frequency: string;
    placements: AdPlacements;
}

export const DEFAULTS: GoogleAdsConfig = {
    client: '',
    test: false,
    frequency: '120s',
    placements: { preroll: true, next: true },
};

/** What decides the ads of a page (`GoogleAds.forPage`). */
export interface ForPageOptions {
    /** The feature flag `ads` for this player (shared/flags.ts); false = no ads, whatever the address says. */
    allowed?: boolean;
    /** The page address' query (`?ads=test` / `?ads=off`). */
    search?: string;
    /** A browser driven by a program. */
    automated?: boolean;
}

/** Google's tag for ads in HTML5 games (AdSense H5 Games Ads, the Ad Placement API). */
const SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
/** Publisher id of `?ads=test` while ads.json has none (the one of Google's examples): test ads need no account. */
const TEST_CLIENT = 'ca-pub-123456789';
/** Time between two test ads: Google's shortest, so every place can be tried. */
const TEST_FREQUENCY = '30s';
/** Without Google's script after this long (an ad blocker, no network) the game starts without it. */
const LOAD_TIMEOUT_MS = 5000;
/** Longest wait for the end of a preroll once the script is there (a video ad with its countdown). */
const PREROLL_TIMEOUT_MS = 45_000;

/** What Google reports when a break is over (`breakStatus`: viewed, dismissed, frequencyCapped, notReady…). */
interface PlacementInfo {
    breakType: string;
    breakName: string;
    breakFormat: string;
    breakStatus: string;
}
/** `adBreak()`: a preroll takes only `adBreakDone`; the other breaks also `beforeAd` / `afterAd`. */
interface AdBreak {
    type: 'preroll' | 'next';
    name: string;
    beforeAd?: () => void;
    adBreakDone?: (info: PlacementInfo) => void;
}
/** `adConfig()`: `preloadAdBreaks` counts only the first time; `sound` follows the game's mute button. */
interface AdConfig {
    preloadAdBreaks?: 'on' | 'auto';
    sound?: 'on' | 'off';
}
/** Google's queue: `adBreak(o)` and `adConfig(o)` are both `adsbygoogle.push(o)`. */
type AdQueue = Array<AdBreak | AdConfig>;

/**
 * Full-screen Google ads at the natural breaks of a game, through AdSense H5 Games Ads
 * (the Ad Placement API): before it starts (`preroll`) and as the player begins the next round (`next`).
 * The game only names the break; Google decides whether an ad is ready and how often one shows.
 *
 * ```ts
 * const ads = GoogleAds.forPage({ allowed: features.ads });   // flag + ads.json + ?ads=test / ?ads=off
 * await ads.preroll();               // then start the game
 * ads.next('bricks-next');           // the next level was chosen
 * ```
 * Without a publisher id it does nothing and loads nothing from Google.
 * While an ad covers the game `paused$` is true: core silences the sound and stops the stage.
 * The consent message of the EEA (GDPR) is Google's own, set up in AdSense → Privacy & messaging.
 */
export class GoogleAds {
    private readonly paused = new BehaviorSubject(false);
    /** True while an ad covers the game. */
    readonly paused$: Observable<boolean> = this.paused.pipe(distinctUntilChanged());
    private readonly config: GoogleAdsConfig;
    private loading: Promise<boolean> | null = null;
    private prerolled = false;
    private soundOn = true;

    constructor(config: Partial<GoogleAdsConfig> = {}) {
        this.config = { ...DEFAULTS, ...config, placements: { ...DEFAULTS.placements, ...config.placements } };
    }

    /**
     * The ads of play.html: `ads.json`, changed by the page address –
     * `?ads=test` shows Google's test ads (also before there is an account), `?ads=off` none.
     * A browser driven by a program (`navigator.webdriver`: the checks, screenshots, the MCP tools) gets none
     * unless it asks for `?ads=test`: Google counts such views as invalid traffic, and the checks fail on its console errors.
     * `allowed: false` (the feature flag `ads` is off for this player) means none at all, test ads included.
     */
    static forPage({ allowed = true, search = location.search, automated = navigator.webdriver === true }: ForPageOptions = {}): GoogleAds {
        const mode = new URLSearchParams(search).get('ads');
        if (!allowed) return new GoogleAds({ ...settings, client: '' });
        if (mode === 'test') return new GoogleAds({ ...settings, client: settings.client || TEST_CLIENT, test: true, frequency: TEST_FREQUENCY });
        if (mode === 'off' || automated) return new GoogleAds({ ...settings, client: '' });
        return new GoogleAds(settings);
    }

    /** False without a publisher id: every call is then a no-op. */
    get enabled(): boolean {
        return this.config.client !== '';
    }

    /** An ad covers the game now. */
    get covering(): boolean {
        return this.paused.value;
    }

    /** Tells Google whether the game's sound is on, so its ads keep to the same. */
    sound(on: boolean): void {
        this.soundOn = on;
        if (this.loading) this.push({ sound: on ? 'on' : 'off' });
    }

    /**
     * An ad before the game, once per page. Resolves when the game may start:
     * after the ad, at once when Google has none, without waiting when its script cannot load.
     */
    async preroll(): Promise<void> {
        if (!this.enabled || !this.config.placements.preroll || this.prerolled) return;
        this.prerolled = true;
        if (!(await this.load())) return;
        this.paused.next(true);
        await new Promise<void>((done) => {
            const timer = setTimeout(done, PREROLL_TIMEOUT_MS);
            this.push({ type: 'preroll', name: 'game-start', adBreakDone: () => (clearTimeout(timer), done()) });
        });
        this.paused.next(false);
    }

    /** An ad as the player begins the next round (`name` for the AdSense reports); the game goes on after it. */
    next(name: string): void {
        if (!this.enabled || !this.config.placements.next || this.paused.value) return;
        void this.load();
        this.push({
            type: 'next',
            name,
            beforeAd: () => this.paused.next(true),
            adBreakDone: () => this.paused.next(false),
        });
    }

    /** Adds Google's script once; true when it has loaded. Its queue takes calls before that. */
    private load(): Promise<boolean> {
        this.loading ??= new Promise<boolean>((resolve) => {
            const { client, test, frequency } = this.config;
            const script = document.createElement('script');
            script.async = true;
            script.crossOrigin = 'anonymous';
            script.src = `${SCRIPT_URL}?client=${encodeURIComponent(client)}`;
            script.dataset.adClient = client;
            if (frequency) script.dataset.adFrequencyHint = frequency;
            if (test) script.dataset.adbreakTest = 'on';
            const timer = setTimeout(() => resolve(false), LOAD_TIMEOUT_MS);
            script.onload = () => (clearTimeout(timer), resolve(true));
            script.onerror = () => (clearTimeout(timer), resolve(false));
            this.push({ preloadAdBreaks: 'on', sound: this.soundOn ? 'on' : 'off' });
            document.head.append(script);
        });
        return this.loading;
    }

    private push(call: AdBreak | AdConfig): void {
        const page = window as unknown as { adsbygoogle?: AdQueue };
        (page.adsbygoogle ??= []).push(call);
    }
}
