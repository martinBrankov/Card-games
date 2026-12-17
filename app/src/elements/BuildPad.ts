import { Circle, Graphics, Sprite, Text } from 'pixi.js';
import { Control, type ControlCommands, type ControlConfig, type ControlOutput } from './base/Control';
import { type Settings } from './base/Element';
import type { ElementContext } from './base/context';

/** What a pad shows: free (nothing chosen), open to the chosen thing, taken, or not available now. */
export type BuildPadStatus = 'free' | 'open' | 'taken' | 'blocked';

export interface BuildPadConfig extends ControlConfig {
    /** Side of the square the pad shows, px. */
    size: number;
    /** Side of the touch target, px (at least a finger). */
    hitSize: number;
    status: BuildPadStatus;
    /** The keyboard cursor stands on it. */
    focused: boolean;
    assets: {
        /** A picture of the pad (asset alias), `size` wide; the outlines then follow its oval. null = drawn square. */
        picture: string | null;
    };
}

export interface BuildPadCommands extends ControlCommands {
    setStatus: BuildPadStatus;
    setPicture: { picture: string; size: number; hitSize?: number };
    setFocused: boolean;
}

export interface BuildPadOutput extends ControlOutput {
    /** The pad was tapped. */
    tap: void;
}

const DEFAULTS: BuildPadConfig = { disabled: false, size: 88, hitSize: 76, status: 'free', focused: false, assets: { picture: null } };

/**
 * A place where something may be built (a tower pad on a tower-defense map). The status is told by shape,
 * outline and a sign as well as by colour: *free* – a thin outline; *open* – a thick gold outline with a „+“
 * (the chosen tower may go here); *taken* – a solid outline and a filled corner mark; *blocked* – dimmed
 * with a „✕“. With a picture (a glowing pad on a map) the picture alone is the pad, without outlines or signs;
 * a taken pad's picture is hidden (the tower stands there; the pad still takes taps). Origin = centre.
 */
export class BuildPad extends Control<BuildPadConfig, BuildPadCommands, BuildPadOutput> {
    private readonly picture = new Sprite();
    private readonly art = new Graphics();
    private readonly sign = new Text({ text: '' });

    constructor(settings?: Settings<BuildPadConfig>, context?: ElementContext) {
        super('BuildPad', DEFAULTS, settings, context);
        this.sign.anchor.set(0.5);
        this.picture.anchor.set(0.5);
        this.addChild(this.picture, this.art, this.sign);
        this.onCommand('setPicture', ({ picture, size, hitSize = this.config.hitSize }) => this.configure({ size, hitSize, assets: { picture } }));
        this.onCommand('setStatus', (status) => {
            if (status !== this.config.status) this.configure({ status });
        });
        this.onCommand('setFocused', (focused) => {
            if (focused !== this.config.focused) this.configure({ focused });
        });
        this.ready();
    }

    get status(): BuildPadStatus {
        return this.config.status;
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    protected override onTap(): void {
        this.notify('tap');
    }

    protected override onConfigure(): void {
        this.hitArea = new Circle(0, 0, this.config.hitSize / 2);
    }

    protected render(): void {
        if (!this.hitArea) this.hitArea = new Circle(0, 0, this.config.hitSize / 2);
        const texture = this.config.assets.picture ? this.context.assets.texture(this.config.assets.picture) : null;
        this.picture.visible = Boolean(texture);
        if (texture) return this.renderPicture(texture.height / texture.width);
        const { size, status, focused } = this.config;
        const theme = this.context.theme;
        const hover = this.state === 'hover' || this.state === 'pressed';
        const half = size / 2;
        const r = size * 0.16;
        const g = this.art.clear();
        let sign = '';
        let signColor = theme.accent;
        if (status === 'open') {
            g.roundRect(-half, -half, size, size, r).fill({ color: theme.accent, alpha: hover ? 0.42 : 0.22 }).stroke({ width: 5, color: hover ? theme.accentHover : theme.accent });
            sign = '+';
        } else if (status === 'taken') {
            g.roundRect(-half, -half, size, size, r).stroke({ width: 4, color: theme.info });
            g.roundRect(half - 22, half - 22, 18, 18, 4).fill(theme.info);
        } else if (status === 'blocked') {
            g.roundRect(-half, -half, size, size, r).fill({ color: 0x1b140e, alpha: 0.5 }).stroke({ width: 3, color: theme.danger });
            sign = '✕';
            signColor = theme.danger;
        } else {
            g.roundRect(-half, -half, size, size, r).stroke({ width: 2, color: theme.border, alpha: hover ? 0.9 : 0.5 });
        }
        if (focused) g.roundRect(-half - 7, -half - 7, size + 14, size + 14, r + 5).stroke({ width: 3, color: 0xffffff });
        this.sign.visible = sign !== '';
        this.sign.text = sign;
        this.sign.style = { fontFamily: theme.font, fontSize: size * 0.5, fontWeight: '800', fill: signColor };
        this.sign.alpha = status === 'blocked' ? 0.85 : 1;
        this.sign.y = 0;
    }

    /**
     * The pad as a picture (`ratio` = its height / width): only the picture, as drawn – no outlines, signs or
     * dimming (Martin); a taken pad hides it under the tower. The keyboard cursor still gets an oval, since it
     * would be invisible otherwise.
     */
    private renderPicture(ratio: number): void {
        const { size, status, focused, assets } = this.config;
        this.picture.texture = this.context.assets.texture(assets.picture!)!;
        this.picture.setSize(size, size * ratio);
        this.picture.visible = status !== 'taken';
        this.picture.alpha = 1;
        const g = this.art.clear();
        if (focused) g.ellipse(0, 0, size / 2 + 6, (size / 2) * ratio + 6).stroke({ width: 3, color: 0xffffff });
        this.sign.visible = false;
    }
}

