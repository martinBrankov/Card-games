import type { Texture, TextureSource } from 'pixi.js';

/**
 * What the scene still waits for. A play page starts with the pictures of its first screen; the others arrive later
 * (`core/game/PictureQueue`). Until then a texture has its real size and an empty source, listed here. The page
 * (`core/game/SceneGate`) finds the listed sources that are on the screen and shows the loader over the last scene.
 * Everywhere else (tests, the design tool, the showcase) nothing is ever listed: packs load whole.
 */
const sources = new Map<TextureSource, () => Promise<void>>();
const loads = new Set<Promise<unknown>>();
let first: Promise<void> = Promise.resolve();

/** `source` is empty until `load()` resolves; `load` may be called again and again (the first call puts it first in line). */
export function markPending(source: TextureSource, load: () => Promise<void>): void {
    sources.set(source, load);
}

export function markLoaded(source: TextureSource): void {
    sources.delete(source);
}

/** Brings the picture of a source at once; null when it is not waited for. */
export function pendingLoad(source: TextureSource | null | undefined): (() => Promise<void>) | null {
    return (source && sources.get(source)) ?? null;
}

/** Resolves when the picture of a texture can be read (`source.resource`). */
export async function pictureReady(texture: Texture | null | undefined): Promise<void> {
    await pendingLoad(texture?.source)?.();
}

/**
 * `baked` is a picture painted from the pixels of `original` (a rounded piece, a feathered edge). Paints it now or,
 * when the original has not arrived yet, as soon as it has; until then `baked` is waited for like a file.
 */
export function paintFrom(original: Texture, baked: Texture, paint: (image: CanvasImageSource) => void): void {
    const load = pendingLoad(original.source);
    const run = () => {
        if (original.source?.resource) paint(original.source.resource as CanvasImageSource);
    };
    if (!load) return run();
    const { source } = baked;
    let painted: Promise<void> | null = null;
    markPending(source, () => (painted ??= load().then(() => {
        markLoaded(source);
        if (source.destroyed) return;
        run();
        source.update();
    })));
}

/** A model (or anything that is not a picture) the current scene cannot do without. */
export function sceneNeeds(load: Promise<unknown>): void {
    const done = () => loads.delete(load);
    loads.add(load);
    load.then(done, done);
}

/** The loads of `sceneNeeds` that are still running. */
export function neededLoads(): Promise<unknown>[] {
    return [...loads];
}

/** Resolves when the first screen is shown: what is not on it starts loading then. At once where nothing is prioritised. */
export function afterFirstScreen(): Promise<void> {
    return first;
}

export function setFirstScreen(shown: Promise<void>): void {
    first = shown;
}

/** Whether anything is waited for at all (cheap: asked before every frame). */
export function anythingPending(): boolean {
    return sources.size > 0 || loads.size > 0;
}
