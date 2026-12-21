import { cardTheme } from '../../elements/base/cardTheme';
import { Ticker, type Container } from 'pixi.js';

/** How long a screen takes to settle into a new arrangement (ms). */
export const LAYOUT_MOTION_MS = 320;
/** How far a row rises while it fades in, in its own units. */
const RISE = 14;

type EventMode = Container['eventMode'];

/** Where a part is and how big it is. */
interface Pose {
    x: number;
    y: number;
    sx: number;
    sy: number;
}

/** One part on its way: from a pose / alpha to another. */
interface Track {
    part: Container;
    from: Pose;
    to: Pose;
    /** null: the part fades itself (a hint line), only its place moves. */
    alpha: { from: number; to: number } | null;
    elapsed: number;
}

/** What `morph` changes besides the layout. */
export interface MotionChange {
    /** Parts that just became needed: they rise and fade in. */
    shown?: readonly Container[];
    /** Parts no longer needed: they fade out, then hide; their room goes at once. */
    hidden?: readonly Container[];
    /** The changed parts fade themselves (hint lines): only their place is animated, and a hidden one goes at once. */
    ownAlpha?: boolean;
}

/** A part on its way out: drawn while it fades, out of every layout; what to give back when it is hidden. */
interface Leaving {
    alpha: number;
    mode: EventMode;
}

const poseOf = (part: Container): Pose => ({ x: part.x, y: part.y, sx: part.scale.x, sy: part.scale.y });

const samePose = (a: Pose, b: Pose) => a.x === b.x && a.y === b.y && a.sx === b.sx && a.sy === b.sy;

/** Fast start, soft landing. */
const smooth = (t: number) => 1 - (1 - t) ** 3;

function reducedMotion(): boolean {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Animated changes of a screen's arrangement. When a row of controls appears or goes, `morph` lets
 * every part glide (and scale) from where it is to where the new layout puts it – so the board grows
 * into the space a hidden row leaves and gives it back when the row returns –, lifts and fades the new
 * row in and fades the old one out before it hides. `fade` does the same for a part that keeps its
 * place (screens whose layout reserves room for it). A plain layout (a resize) calls `settle()` first.
 *
 * While a part fades out it stays `visible` (so it is drawn) but takes no taps; `morph` hides it for
 * the layout it runs, so the layout already gives its room away.
 */
export class LayoutMotion {
    private readonly tracks = new Map<Container, Track>();
    private readonly leaving = new Map<Container, Leaving>();
    /** Parts fading in, with the alpha they rest at. */
    private readonly entering = new Map<Container, number>();
    private inLayout = false;
    private ticking = false;

    constructor(private readonly duration = LAYOUT_MOTION_MS) {}

    /** True while `morph` runs its layout: that layout must not `settle()`. */
    get morphing(): boolean {
        return this.inLayout;
    }

    /** Something is still on its way (a new layout should glide on from here rather than jump). */
    get moving(): boolean {
        return this.tracks.size > 0;
    }

    /** Whether `part` is on its way out (still drawn, already out of the layout). */
    isLeaving(part: Container): boolean {
        return this.leaving.has(part);
    }

    /** Whether `part` counts as shown: visible and not fading out. */
    isShown(part: Container): boolean {
        return part.visible && !this.leaving.has(part);
    }

    /** Ends every animation in its final state (the layout that follows places the parts). */
    settle(): void {
        for (const track of [...this.tracks.values()]) this.finish(track);
        this.tracks.clear();
        for (const [part, rest] of this.leaving) this.hide(part, rest);
        this.leaving.clear();
        for (const [part, alpha] of this.entering) if (!part.destroyed) part.alpha = alpha;
        this.entering.clear();
        this.stopTicking();
    }

    /**
     * Shows / hides parts and lays the screen out again, animated: `layout` places the parts as they
     * should end up, then every part in `parts` glides there from where it was.
     */
    morph(parts: readonly Container[], layout: () => void, change: MotionChange = {}): void {
        const own = new Set(change.ownAlpha ? [...(change.shown ?? []), ...(change.hidden ?? [])] : []);
        for (const part of change.shown ?? []) {
            if (own.has(part)) part.visible = true;
            else this.markShown(part);
        }
        for (const part of change.hidden ?? []) {
            if (own.has(part)) part.visible = false;
            else this.markHidden(part);
        }
        if (this.duration <= 0 || reducedMotion()) {
            this.settle();
            this.runLayout(layout);
            return;
        }
        const from = new Map<Container, Pose>();
        for (const part of parts) if (!part.destroyed) from.set(part, poseOf(part));
        this.tracks.clear();
        for (const part of this.leaving.keys()) part.visible = false;
        this.runLayout(layout);
        for (const part of parts) {
            if (part.destroyed) continue;
            const start = from.get(part)!;
            const rest = this.leaving.get(part);
            if (rest) {
                part.visible = true;
                this.add(part, start, start, { from: part.alpha, to: 0 });
                continue;
            }
            if (!part.visible) continue;
            const end = poseOf(part);
            if (own.has(part)) {
                this.add(part, { ...end, y: end.y + RISE * end.sy }, end, null);
                continue;
            }
            const alpha = this.entering.get(part);
            if (alpha === undefined) {
                if (!samePose(start, end)) this.add(part, start, end, this.tracked(part));
                continue;
            }
            // a new row rises into its place; one that was already coming keeps coming from where it is
            const fresh = part.alpha === 0;
            this.add(part, fresh ? { ...end, y: end.y + RISE * end.sy } : start, end, { from: part.alpha, to: alpha });
        }
        // parts on their way out that the layout does not know (`parts` left them out) keep fading
        for (const part of this.leaving.keys()) {
            if (this.tracks.has(part) || part.destroyed) continue;
            part.visible = true;
            const here = poseOf(part);
            this.add(part, here, here, { from: part.alpha, to: 0 });
        }
        for (const [part, alpha] of this.entering) {
            if (this.tracks.has(part)) continue;
            this.entering.delete(part);
            if (!part.destroyed) part.alpha = alpha;
        }
        this.startTicking();
    }

    /** Shows or hides a part where it is (its place stays reserved), with a fade. */
    fade(part: Container, shown: boolean): void {
        if (part.destroyed) return;
        if (shown === this.isShown(part)) return;
        if (this.duration <= 0 || reducedMotion()) {
            const rest = this.leaving.get(part);
            if (rest) {
                this.leaving.delete(part);
                part.eventMode = rest.mode;
                part.alpha = rest.alpha;
            }
            part.visible = shown;
            return;
        }
        const here = poseOf(part);
        if (shown) {
            this.markShown(part);
            this.add(part, here, here, { from: part.alpha, to: this.entering.get(part) ?? 1 });
        } else {
            this.markHidden(part);
            part.visible = true;
            this.add(part, here, here, { from: part.alpha, to: 0 });
        }
        this.startTicking();
    }

    // ---------------------------------------------------------------- state

    /** A part comes (back): it starts transparent – or from where its fade-out got to. */
    private markShown(part: Container): void {
        const rest = this.leaving.get(part);
        if (rest) {
            this.leaving.delete(part);
            part.eventMode = rest.mode;
            this.entering.set(part, rest.alpha);
        } else if (!this.entering.has(part)) {
            this.entering.set(part, part.alpha || 1);
            part.alpha = 0;
        }
        part.visible = true;
    }

    /** A part goes: it takes no taps from now on and is hidden when its fade ends. */
    private markHidden(part: Container): void {
        if (this.leaving.has(part)) return;
        const alpha = this.entering.get(part) ?? part.alpha;
        this.entering.delete(part);
        this.leaving.set(part, { alpha: alpha || 1, mode: part.eventMode });
        part.eventMode = 'none';
        part.visible = false;
    }

    private hide(part: Container, rest: Leaving): void {
        if (part.destroyed) return;
        part.visible = false;
        part.alpha = rest.alpha;
        part.eventMode = rest.mode;
    }

    private runLayout(layout: () => void): void {
        this.inLayout = true;
        try {
            layout();
        } finally {
            this.inLayout = false;
        }
    }

    // ---------------------------------------------------------------- frames

    private add(part: Container, from: Pose, to: Pose, alpha: Track['alpha']): void {
        this.tracks.set(part, { part, from, to, alpha, elapsed: 0 });
        this.apply(this.tracks.get(part)!, 0);
    }

    /** A part that only moves keeps its alpha – unless it was still fading in or out (then it goes on). */
    private tracked(part: Container): Track['alpha'] {
        const alpha = this.entering.get(part);
        return alpha === undefined ? null : { from: part.alpha, to: alpha };
    }

    private apply({ part, from, to, alpha }: Track, k: number): void {
        const mix = (a: number, b: number) => a + (b - a) * k;
        part.position.set(mix(from.x, to.x), mix(from.y, to.y));
        part.scale.set(mix(from.sx, to.sx), mix(from.sy, to.sy));
        if (alpha) part.alpha = mix(alpha.from, alpha.to);
    }

    /** The track's last frame, then what its end means: a part that went is hidden, one that came rests. */
    private finish(track: Track): void {
        const { part } = track;
        if (part.destroyed) return;
        this.apply(track, 1);
        const rest = this.leaving.get(part);
        if (rest) {
            this.leaving.delete(part);
            this.hide(part, rest);
        }
        const alpha = this.entering.get(part);
        if (alpha !== undefined) {
            this.entering.delete(part);
            part.alpha = alpha;
        }
    }

    private readonly step = (ticker: Ticker): void => {
        for (const track of [...this.tracks.values()]) {
            if (track.part.destroyed) {
                this.tracks.delete(track.part);
                this.leaving.delete(track.part);
                this.entering.delete(track.part);
                continue;
            }
            track.elapsed += ticker.deltaMS;
            const t = Math.min(1, track.elapsed / this.duration);
            if (t < 1) {
                this.apply(track, smooth(t));
                continue;
            }
            this.tracks.delete(track.part);
            this.finish(track);
        }
        if (!this.tracks.size) this.stopTicking();
    };

    private startTicking(): void {
        if (this.ticking || !this.tracks.size) return;
        this.ticking = true;
        Ticker.shared.add(this.step);
    }

    private stopTicking(): void {
        if (!this.ticking) return;
        this.ticking = false;
        Ticker.shared.remove(this.step);
    }

    /** Stops for good (the screen is being destroyed). */
    dispose(): void {
        this.tracks.clear();
        this.leaving.clear();
        this.entering.clear();
        this.stopTicking();
    }
}

/** Scope table transitions to the Emerald play page; previews keep immediate placement. */
export function cardLayoutMotion() {
    return cardTheme ? new LayoutMotion() : null;
}

const loose = new LayoutMotion();
/** Parts `fadeShown` has seen: the first call sets the starting state at once. */
const known = new WeakSet<Container>();

/**
 * Shows or hides a part where it is, with a short fade (for screens that keep its place). While it
 * fades out it is still drawn but takes no taps. Set the part's own alpha before calling this.
 * The first call for a part (the game's first state) is not animated.
 */
export function fadeShown(part: Container, shown: boolean): void {
    if (!known.has(part)) {
        known.add(part);
        part.visible = shown;
        return;
    }
    loose.fade(part, shown);
}

/** Whether a part counts as shown (visible and not fading out through `fadeShown`). */
export function isShown(part: Container): boolean {
    return loose.isShown(part);
}
