import { Sprite } from 'pixi.js';
import type { Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface PictureConfig {
    /** Asset alias / URL. */
    image: string | null;
    width: number;
    /** null = keep the picture's shape. */
    height: number | null;
    /** 0 = left/top, 0.5 = center, 1 = right/bottom. */
    anchorX: number;
    anchorY: number;
}

export interface PictureCommands {
    setImage: string | null;
    setSize: { width: number; height?: number | null };
}

export type PictureOutput = object;

const DEFAULTS: PictureConfig = { image: null, width: 100, height: null, anchorX: 0.5, anchorY: 0.5 };

/** A picture from the assets (a title, an emblem…), so a game can show one without touching elements. */
export class Picture extends Component<PictureConfig, PictureCommands, PictureOutput> {
    private readonly sprite = new Sprite();

    constructor(settings?: Settings<PictureConfig>, context?: ComponentContext) {
        super('Picture', DEFAULTS, settings, context);
        this.addChild(this.sprite);
        this.eventMode = 'none';
        this.onCommand('setImage', (image) => this.configure({ image }));
        this.onCommand('setSize', (size) => this.configure(size));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.sprite.height;
    }

    protected render(): void {
        const { image, width, height, anchorX, anchorY } = this.config;
        const texture = image ? this.context.assets.texture(image) : null;
        this.sprite.visible = Boolean(texture);
        if (!texture) return;
        this.sprite.texture = texture;
        this.sprite.anchor.set(anchorX, anchorY);
        this.sprite.width = width;
        this.sprite.height = height ?? (texture.height * width) / texture.width;
    }
}
