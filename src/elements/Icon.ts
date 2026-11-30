import type { Container, Texture } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';
import { createIconView } from './base/icons';

export interface IconConfig {
    /** Built-in icon name ('play', 'plus', 'send'…), an asset alias / URL, or a Texture. */
    asset: string | Texture | null;
    size: number;
    /** Tint. Built-in icons are white, so this is their color. */
    color: number;
}

export interface IconCommands {
    setAsset: string | Texture | null;
    setColor: number;
}

export type IconOutput = object;

const DEFAULTS: IconConfig = { asset: null, size: 24, color: 0xffffff };

/** A small picture: built-in vector icon or a texture. Origin = center. */
export class Icon extends Element<IconConfig, IconCommands, IconOutput> {
    private view: Container | null = null;
    private shownAsset: IconConfig['asset'] | undefined = undefined;
    private shownSize = 0;

    constructor(settings?: Settings<IconConfig>, context?: ElementContext) {
        super('Icon', DEFAULTS, settings, context);
        this.onCommand('setAsset', (a) => this.configure({ asset: a }));
        this.onCommand('setColor', (c) => this.configure({ color: c }));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    protected render(): void {
        const { asset, size, color } = this.config;
        if (asset !== this.shownAsset || size !== this.shownSize) this.rebuild();
        this.tint = color;
    }

    private rebuild(): void {
        this.view?.destroy();
        this.view = this.createView();
        if (this.view) this.addChild(this.view);
        this.shownAsset = this.config.asset;
        this.shownSize = this.config.size;
    }

    private createView(): Container | null {
        return createIconView(this.config.asset, this.config.size, this.context.assets);
    }
}
