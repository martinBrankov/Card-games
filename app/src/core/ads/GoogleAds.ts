import { BehaviorSubject, distinctUntilChanged, type Observable } from 'rxjs';
import settings from './ads.json';
import type { HousePlace } from './HouseBreak';

/** What core asks of the ads of a page (`App.wireAds`). */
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
    /** The ad unit (`data-ad-slot`) beside the game on a computer (`SideAd.ts`); empty = our own only. */
    side: string;
}

export const DEFAULTS: GoogleAdsConfig = {
    client: '',
    test: false,
    frequency: '120s',
    placements: { preroll: true, next: true },
    side: '',
};

/** `frequency` of ads.json in ms: also the least time between a full-screen ad and one of our own. */
export const FREQUENCY_MS = parseInt(settings.frequency, 10) * 1000;

/** What decides the ads of a page (`GoogleAds.forPage`). */
export interface ForPageOptions {
    /** The feature flag `ads` for this player (shared/flags.ts); false = no ads, whatever the address says. */
    allowed?: boolean;
    /** The page address' query (`?ads=test` / `?ads=off` / `?ads=house`). */
    search?: string;
    /** A browser driven by a program. */
    automated?: boolean;
    /** Our own ads, for the places Google leaves empty. */
    house?: HousePlace;
    /** An emulator of the app: real places, Google's test ads in them. */
    testAds?: boolean;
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

/** Our own ad after a pressed button comes at once or not at all: later it would cut into the new round. */
const HOUSE_LATEST_MS = 1000;
/** Google's answers after which our own ad does not come: an ad was shown, or it was too soon for one. */
const NO_HOUSE = new Set(['viewed', 'dismissed', 'frequencyCapped']);

/** A display unit without an answer after this long counts as empty. */
const DISPLAY_TIMEOUT_MS = 8000;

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
/** Google's queue: `adBreak(o)` and `adConfig(o)` are both `adsbygoogle.push(o)`; an empty object asks for the next display unit. */
type AdQueue = Array<AdBreak | AdConfig | Record<string, never>>;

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
 * When Google has no ad (or its script is blocked) our own takes the place (`HouseBreak`).
 * Without a publisher id nothing is loaded from Google.
 * While an ad covers the game `paused$` is true: core silences the sound and stops the stage.
 * In the mobile app the full-screen ads are AdMob's (`NativeAds`); everything else is the same.
 * The consent message of the EEA (GDPR) is Google's own, set up in AdSense → Privacy & messaging.
 */
export class GoogleAds implements GameAds {
    protected readonly paused = new BehaviorSubject(false);
    /** True while an ad covers the game. */
    readonly paused$: Observable<boolean> = this.paused.pipe(distinctUntilChanged());
    protected readonly config: GoogleAdsConfig;
    private loading: Promise<boolean> | null = null;
    private prerolled = false;
    private soundOn = true;
    onSideRound?: () => void;

    constructor(config: Partial<GoogleAdsConfig> = {}, protected readonly house: HousePlace | null = null) {
        this.config = { ...DEFAULTS, ...config, placements: { ...DEFAULTS.placements, ...config.placements } };
    }

    /**
     * The ads of play.html: `ads.json`, changed by the page address –
     * `?ads=test` shows Google's test ads (also before there is an account), `?ads=off` none,
     * `?ads=house` only our own (also in an automated browser: nothing is asked of Google).
     * A browser driven by a program (`navigator.webdriver`: the checks, screenshots, the MCP tools) gets none
     * unless it asks for `?ads=test`: Google counts such views as invalid traffic, and the checks fail on its console errors.
     * `allowed: false` (the feature flag `ads` is off for this player) means none at all, test ads included.
     */
    static forPage({ allowed = true, search = location.search, automated = navigator.webdriver === true, house, testAds = false }: ForPageOptions = {}): GoogleAds {
        const mode = new URLSearchParams(search).get('ads');
        if (!allowed) return new this({ ...settings, client: '' });
        if (mode === 'house') return new this({ ...settings, client: '' }, house);
        if (mode === 'test') return new this({ ...settings, client: settings.client || TEST_CLIENT, test: true, frequency: TEST_FREQUENCY });
        if (mode === 'off' || automated) return new this({ ...settings, client: '' });
        return new this({ ...settings, test: settings.test || testAds }, house);
    }

    /** False without a publisher id and ads of our own: every call is then a no-op. */
    get enabled(): boolean {
        return this.config.client !== '' || !!this.house;
    }

    /** An ad covers the game now. */
    get covering(): boolean {
        return this.paused.value;
    }

    /** An ad the player asked for (shared/rewardAds.ts) covers the game, or is over: the next one keeps its distance. */
    asked(on: boolean): void {
        if (!on) this.house?.googleShown();
        this.paused.next(on);
    }

    /** Tells Google whether the game's sound is on, so its ads keep to the same. */
    sound(on: boolean): void {
        this.soundOn = on;
        if (this.loading) this.push({ sound: on ? 'on' : 'off' });
    }

    /**
     * An ad before the game, once per page. Resolves when the game may start: after the ad (Google's, else ours),
     * at once when there is none.
     */
    async preroll(): Promise<void> {
        if (!this.enabled || !this.config.placements.preroll || this.prerolled) return;
        this.prerolled = true;
        if (this.house) await this.house.ready;
        if (!this.asksGoogle() || !(await this.googlePreroll())) await this.showHouse();
    }

    /** An ad as the player begins the next round (`name` for the AdSense reports); the game goes on after it. */
    next(name: string, sideOnly = false): void {
        this.onSideRound?.();
        if (sideOnly) return;
        if (!this.enabled || !this.config.placements.next || this.paused.value) return;
        if (!this.asksGoogle()) return void this.showHouse();
        const pressed = Date.now();
        const instead = () => {
            if (Date.now() - pressed < HOUSE_LATEST_MS) void this.showHouse();
        };
        this.googleNext(name, instead);
    }

    /** Google's ad between two rounds; `instead` = it had none. */
    protected googleNext(name: string, instead: () => void): void {
        void this.load().then((loaded) => !loaded && instead());
        let shown = false;
        this.push({
            type: 'next',
            name,
            beforeAd: () => {
                shown = true;
                this.house?.googleShown();
                this.paused.next(true);
            },
            adBreakDone: (info) => {
                this.paused.next(false);
                if (!shown && !NO_HOUSE.has(info.breakStatus)) instead();
            },
        });
    }

    /** A display unit of `size` in `box`, beside the game. False = Google has none (nothing is left in `box`). */
    async display(box: HTMLElement, [width, height]: readonly [number, number]): Promise<boolean> {
        const { client, side, test } = this.config;
        if (!client || !side || !(this.house?.asksGoogle(false) ?? true) || !(await this.load())) return false;
        const unit = document.createElement('ins');
        unit.className = 'adsbygoogle';
        unit.style.cssText = `display:inline-block;width:${width}px;height:${height}px`;
        Object.assign(unit.dataset, { adClient: client, adSlot: side }, test && { adtest: 'on' });
        box.append(unit);
        const filled = await new Promise<boolean>((done) => {
            const timer = setTimeout(done, DISPLAY_TIMEOUT_MS, false);
            new MutationObserver((_, watch) => {
                if (!unit.dataset.adStatus) return;
                clearTimeout(timer);
                watch.disconnect();
                done(unit.dataset.adStatus === 'filled');
            }).observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
            this.push({});
        });
        if (!filled) unit.remove();
        return filled;
    }

    private asksGoogle(): boolean {
        return this.config.client !== '' && (this.house?.asksGoogle() ?? true);
    }

    /** False = Google had no ad and ours may come. */
    protected async googlePreroll(): Promise<boolean> {
        if (!(await this.load())) return false;
        this.paused.next(true);
        const status = await new Promise<string>((done) => {
            const timer = setTimeout(done, PREROLL_TIMEOUT_MS, 'frequencyCapped');
            this.push({ type: 'preroll', name: 'game-start', adBreakDone: (info) => (clearTimeout(timer), done(info.breakStatus)) });
        });
        if (status === 'viewed' || status === 'dismissed') this.house?.googleShown();
        this.paused.next(false);
        return NO_HOUSE.has(status);
    }

    private async showHouse(): Promise<void> {
        if (this.paused.value) return;
        const closed = this.house?.show();
        if (!closed) return;
        this.paused.next(true);
        await closed;
        this.paused.next(false);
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

    private push(call: AdQueue[number]): void {
        const page = window as unknown as { adsbygoogle?: AdQueue };
        (page.adsbygoogle ??= []).push(call);
    }
}
