import { Assets, ImageSource, Texture } from 'pixi.js';
import { markLoaded, markPending, setFirstScreen } from '../../elements/base/pending';

/** Pictures downloaded at the same time: for the screen that is waited for, and quietly behind the game. */
const URGENT = 12;
const BACKGROUND = 3;
/** Pauses before a failed download is tried again; after the last one the picture stays empty. */
const RETRIES_MS = [400, 1500, 4000];

interface Job {
    run: () => Promise<void>;
    urgent: boolean;
    /** Only when a screen asks for it, never behind the game. */
    onDemand: boolean;
    started: boolean;
    done: Promise<void>;
    finish: () => void;
}

/**
 * The pictures of a play page by priority: those the screen needs now come first (`markPending` → its load), the rest
 * follow a few at a time once the first screen is shown (`open`). A picture is a texture of its real size from the
 * start, so a game is built and laid out before the files arrive; the file then fills the same texture.
 */
export class PictureQueue {
    private readonly jobs: Job[] = [];
    private running = 0;
    private opened = false;
    private shown!: () => void;

    constructor() {
        setFirstScreen(new Promise<void>((resolve) => (this.shown = resolve)));
    }

    /** A texture for a file of `width` × `height` pixels at `resolution`; it is filled when its turn comes. */
    texture(url: string, width: number, height: number, resolution: number): Texture {
        const source = new ImageSource({ width: width / resolution, height: height / resolution, resolution, alphaMode: 'premultiply-alpha-on-upload', label: url });
        const { uploadMethodId } = source;
        source.uploadMethodId = 'unknown'; // nothing to upload yet: the GPU gets an empty texture
        this.add(source, async () => {
            const loaded = await Assets.loader.load<Texture>({ src: url, data: { resolution } });
            if (!loaded?.source?.resource) throw new Error(`No picture in ${url}`);
            if (source.destroyed) return;
            source.uploadMethodId = uploadMethodId;
            source.resource = loaded.source.resource;
            source.update(); // also takes the file's own size, should the list of sizes be old
        }, url);
        return new Texture({ source, label: url });
    }

    /** Any texture source filled later by `fill` (e.g. a canvas painted from a file). */
    add(source: Texture['source'], fill: () => Promise<void>, name: string, onDemand = false): void {
        let finish!: () => void;
        const job: Job = { run: () => this.attempt(fill, name).then(() => markLoaded(source)), urgent: false, onDemand, started: false, done: new Promise((resolve) => (finish = resolve)), finish: () => finish() };
        this.jobs.push(job);
        markPending(source, () => {
            job.urgent = true;
            this.pump();
            return job.done;
        });
        if (this.opened) this.pump();
    }

    /** The first screen is shown: everything else may come. */
    open(): void {
        this.opened = true;
        this.shown();
        this.pump();
    }

    private pump(): void {
        for (;;) {
            const waiting = this.jobs.filter((job) => !job.started);
            const next = waiting.find((job) => job.urgent) ?? (this.opened ? waiting.find((job) => !job.onDemand) : undefined);
            if (!next || this.running >= (next.urgent ? URGENT : BACKGROUND)) return;
            next.started = true;
            this.running++;
            void next.run().finally(() => {
                this.running--;
                this.jobs.splice(this.jobs.indexOf(next), 1);
                next.finish();
                this.pump();
            });
        }
    }

    private async attempt(fill: () => Promise<void>, name: string): Promise<void> {
        for (const pause of [...RETRIES_MS, null]) {
            try {
                return await fill();
            } catch (error) {
                if (pause === null) return console.error('Picture could not load', name, error);
                await new Promise((resolve) => setTimeout(resolve, pause));
            }
        }
    }
}
