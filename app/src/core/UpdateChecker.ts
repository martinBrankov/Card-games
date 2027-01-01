export interface UpdateCheckerOptions {
    /** Build id of the running app. "dev" disables checking. */
    current: string;
    /** URL of the version file written by the build. Default "./version.json". */
    url?: string;
    /** Poll interval in ms. Default 15 000. Also checks when the tab becomes visible / back online. */
    interval?: number;
    /** Return false to postpone the reload (e.g. while the user is typing). Checked again next poll. */
    canReload?: () => boolean;
    /** Called just before reloading. */
    onUpdate?: (next: string) => void;
    /** Wait this long after showing the notice before reloading. Default 1200 ms. */
    reloadDelay?: number;
}

/**
 * Watches for a newer deploy and reloads the page when one is live. Only for the docs and the showcase: a game is never
 * interrupted (Martin, 1.1.2027), it has the new version the next time it is opened.
 *
 * The build writes version.json; the app knows its own version (__APP_VERSION__).
 * When they differ, the page reloads with ?v=<new version> so no cached HTML is reused.
 */
export class UpdateChecker {
    private timer: ReturnType<typeof setInterval> | null = null;
    private checking = false;
    private reloading = false;
    private readonly opts: Required<Omit<UpdateCheckerOptions, 'onUpdate'>> & Pick<UpdateCheckerOptions, 'onUpdate'>;

    constructor(options: UpdateCheckerOptions) {
        this.opts = {
            url: './version.json',
            interval: 15_000,
            canReload: () => true,
            reloadDelay: 1200,
            ...options,
        };
    }

    get enabled(): boolean {
        return this.opts.current !== 'dev';
    }

    start(): void {
        if (!this.enabled || this.timer) return;
        this.timer = setInterval(() => void this.check(), this.opts.interval);
        document.addEventListener('visibilitychange', this.onVisible);
        window.addEventListener('online', this.onVisible);
        window.addEventListener('focus', this.onVisible);
    }

    stop(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        document.removeEventListener('visibilitychange', this.onVisible);
        window.removeEventListener('online', this.onVisible);
        window.removeEventListener('focus', this.onVisible);
    }

    /** Returns the newer version if there is one. */
    async check(): Promise<string | null> {
        if (!this.enabled || this.checking || this.reloading) return null;
        this.checking = true;
        try {
            const sep = this.opts.url.includes('?') ? '&' : '?';
            const res = await fetch(`${this.opts.url}${sep}t=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) return null;
            const data = (await res.json()) as { version?: string };
            const next = data.version;
            if (!next || next === this.opts.current) return null;
            // Already reloaded for this version but still got the old files (CDN lag) – don't loop
            if (new URLSearchParams(location.search).get('v') === next.slice(0, 7)) return null;
            if (this.opts.canReload()) this.reload(next);
            return next;
        } catch {
            return null; // offline etc. – try again later
        } finally {
            this.checking = false;
        }
    }

    private reload(next: string): void {
        this.reloading = true;
        this.stop();
        this.opts.onUpdate?.(next);
        setTimeout(() => {
            const url = new URL(location.href);
            url.searchParams.set('v', next.slice(0, 7));
            location.replace(url.toString()); // keeps #story=… and ?ws=…
        }, this.opts.reloadDelay);
    }

    private readonly onVisible = (): void => {
        if (document.visibilityState === 'visible') void this.check();
    };
}
