import type { Container, Texture, Ticker } from 'pixi.js';
import { anythingPending, neededLoads, pendingLoad } from '../../elements/base/pending';

/** Everything in Pixi that may show a texture, as far as the search below looks at it. */
interface Drawn {
    texture?: Texture;
    mask?: unknown;
    context?: { instructions?: { data?: { image?: Texture; style?: { texture?: Texture | null } } }[] };
    particleChildren?: { texture?: Texture }[];
}

/** The loads of the visible pictures under `root` that have not arrived. */
export function missingOnScreen(root: Container): Set<() => Promise<void>> {
    const missing = new Set<() => Promise<void>>();
    const look = (texture: Texture | null | undefined) => {
        const load = pendingLoad(texture?.source);
        if (load) missing.add(load);
    };
    const visit = (node: Container) => {
        if (!node.visible || !node.renderable || node.destroyed) return;
        const drawn = node as unknown as Drawn;
        look(drawn.texture);
        for (const { data } of drawn.context?.instructions ?? []) {
            look(data?.image);
            look(data?.style?.texture);
        }
        for (const particle of drawn.particleChildren ?? []) look(particle.texture);
        for (const child of node.children) visit(child);
    };
    visit(root);
    return missing;
}

/**
 * Stands before every frame of a play page. When the scene shows a picture (or needs a model) that is still loading,
 * the frame is not drawn: the last scene stays on the canvas, the game stands still and `busy(true)` lets the page put
 * its loader over it. What is missing is loaded first; then the game goes on with the new scene.
 */
export class SceneGate {
    /** The game waits: nothing moves (`GameHost.sceneHeld`). */
    held = false;
    private waiting: Promise<void> | null = null;

    constructor(private readonly root: Container, private readonly ticker: Ticker, private readonly busy: (on: boolean) => void) {}

    /** Whether this frame may be drawn. */
    readonly pass = (): boolean => {
        if (this.waiting) return false;
        const missing = this.missing();
        if (!missing.length) return true;
        this.hold(missing);
        return false;
    };

    /** Resolves when nothing on the scene is missing (also what arriving parts bring with them). */
    async clear(): Promise<void> {
        for (;;) {
            const missing = this.waiting ? [this.waiting] : this.missing();
            if (!missing.length) return;
            await Promise.allSettled(missing);
        }
    }

    private missing(): Promise<unknown>[] {
        if (!anythingPending()) return [];
        return [...neededLoads(), ...[...missingOnScreen(this.root)].map((load) => load())];
    }

    private hold(missing: Promise<unknown>[]): void {
        this.held = true;
        this.ticker.stop();
        this.busy(true);
        this.waiting = Promise.allSettled(missing).then(async () => {
            // A part that arrived may show more pictures: all of them before the scene is seen.
            for (let more = this.missing(); more.length; more = this.missing()) await Promise.allSettled(more);
            this.waiting = null;
            this.held = false;
            this.ticker.start();
            this.busy(false);
        });
    }
}
