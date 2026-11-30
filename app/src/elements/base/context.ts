import { Assets, type Container, type Texture } from 'pixi.js';
import { DEFAULT_THEME, type Theme } from './theme';

/** Turns an asset alias / URL into a loaded Texture (or null if it isn't loaded). */
export interface AssetResolver {
    texture(ref: string): Texture | null;
}

/** Default resolver: whatever Pixi `Assets` has already loaded. */
export const pixiAssets: AssetResolver = {
    texture(ref: string): Texture | null {
        return Assets.cache.has(ref) ? (Assets.get<Texture>(ref) ?? null) : null;
    },
};

/**
 * Dependencies every element gets through its constructor (dependency injection).
 * The app (core) builds one and passes it to each element it creates.
 */
export interface ElementContext {
    readonly theme: Theme;
    readonly assets: AssetResolver;
    /** Layer above everything: dropdown lists, tooltips, keyboards. */
    readonly overlay: Container | null;
    /** The whole screen (top-level stage), to notice taps anywhere. */
    readonly screen: Container | null;
}

/** Context for elements created without the app (tests, quick experiments). */
export function defaultContext(): ElementContext {
    return { theme: DEFAULT_THEME, assets: pixiAssets, overlay: null, screen: null };
}
