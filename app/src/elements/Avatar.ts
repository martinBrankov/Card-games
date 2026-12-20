import { cardTheme } from './base/cardTheme';
import { Assets, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';

export interface AvatarConfig {
    texts: { name: string };
    /** Diameter. */
    size: number;
    /** Picture: asset alias / URL or Texture. Initials are shown until (or if not) it loads. */
    image: string | Texture | null;
    /** A round picture under the initials instead of the coloured circle (asset alias); a missing one → the circle. */
    disc: string | null;
    /** Colored ring (e.g. whose turn it is). */
    ring: number | null;
    status: 'online' | 'offline' | null;
}

export interface AvatarCommands {
    setName: string;
    setImage: string | Texture | null;
    setRing: number | null;
    setStatus: 'online' | 'offline' | null;
}

export interface AvatarOutput {
    tap: void;
}

const DEFAULTS: AvatarConfig = { texts: { name: '' }, size: 56, image: null, disc: null, ring: null, status: null };

const PALETTE = [0xe57373, 0xf06292, 0xba68c8, 0x9575cd, 0x7986cb, 0x64b5f6, 0x4fc3f7, 0x4db6ac, 0x81c784, 0xdce775, 0xffb74d, 0xff8a65];

export function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    const first = [...parts[0]][0] ?? '';
    const second = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? '') : ([...parts[0]][1] ?? '');
    return (first + second).toLocaleUpperCase();
}

function colorFor(name: string): number {
    let h = 0;
    for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) | 0;
    return PALETTE[Math.abs(h) % PALETTE.length];
}

/** Round avatar: picture or colored initials, optional ring and status dot. Origin = center. */
export class Avatar extends Element<AvatarConfig, AvatarCommands, AvatarOutput> {
    private readonly ringG = new Graphics();
    private readonly circle = new Graphics();
    private readonly discSprite = new Sprite();
    private hasDisc = false;
    private readonly initials = new Text({ text: '' });
    private readonly photoMask = new Graphics();
    private readonly statusG = new Graphics();
    private photo: Sprite | null = null;
    private loadedImage: AvatarConfig['image'] = null;

    constructor(settings?: Settings<AvatarConfig>, context?: ElementContext) {
        super('Avatar', DEFAULTS, settings, context);
        this.initials.anchor.set(0.5);
        this.discSprite.anchor.set(0.5);
        // photoMask is added only together with a photo – an unused mask would be drawn
        this.addChild(this.ringG, this.circle, this.discSprite, this.initials, this.statusG);
        this.eventMode = 'static';
        this.on('pointertap', () => this.notify('tap'));

        this.onCommand('setName', (name) => this.configure({ texts: { name } }));
        this.onCommand('setImage', (image) => this.configure({ image }));
        this.onCommand('setRing', (ring) => this.configure({ ring }));
        this.onCommand('setStatus', (status) => this.configure({ status }));
        this.render();
    }

    get displayName(): string {
        return this.config.texts.name;
    }

    get size(): number {
        return this.config.size;
    }

    get layoutWidth(): number {
        return this.config.size;
    }

    get layoutHeight(): number {
        return this.config.size;
    }

    protected render(): void {
        const { size, texts, ring, status } = this.config;
        const r = size / 2;
        this.circle.clear().circle(0, 0, r).fill(colorFor(texts.name));
        const disc = this.config.disc ? this.context.assets.texture(this.config.disc) : null;
        if (disc) {
            this.discSprite.texture = disc;
            this.discSprite.setSize(size, size);
        }
        this.hasDisc = Boolean(disc);
        this.photoMask.clear().circle(0, 0, r).fill(0xffffff);
        this.initials.style = { fontFamily: this.context.theme.font, fontWeight: '700', fontSize: Math.round(size * 0.38), fill: 0xffffff };
        this.initials.text = initialsOf(texts.name);
        this.ringG.clear();
        if (cardTheme) this.ringG.circle(0,0,r).stroke({ width: 2, color: 0xffda8b });
        if (ring !== null) this.ringG.circle(0, 0, r + 4).stroke({ width: 3, color: ring });
        this.drawStatus(r, status);
        if (this.config.image !== this.loadedImage) void this.loadImage();
        this.showPhotoOrInitials();
    }

    /** The colored circle (or the disc picture) with initials is only for when there's no picture (a framed picture may not fill the circle). */
    private showPhotoOrInitials(): void {
        this.initials.visible = !this.photo;
        this.circle.visible = !this.photo && !this.hasDisc;
        this.discSprite.visible = !this.photo && this.hasDisc;
    }

    private drawStatus(r: number, status: AvatarConfig['status']): void {
        this.statusG.clear();
        if (!status) return;
        const d = r * 0.7071;
        const sr = Math.max(5, this.config.size * 0.12);
        this.statusG
            .circle(d, d, sr + 2)
            .fill(this.context.theme.bg)
            .circle(d, d, sr)
            .fill(status === 'online' ? this.context.theme.success : this.context.theme.disabledText);
    }

    private async loadImage(): Promise<void> {
        const image = this.config.image;
        this.loadedImage = image;
        this.photo?.destroy();
        this.photo = null;
        if (!image) return;
        try {
            const texture = image instanceof Texture ? image : (cardTheme?.portraits.get(image.split('/').pop()!) ?? this.context.assets.texture(image) ?? (await Assets.load<Texture>(image)));
            if (this.destroyed || this.config.image !== image) return;
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            sprite.scale.set(this.config.size / Math.min(texture.width, texture.height));
            if (!this.photoMask.parent) this.addChild(this.photoMask);
            sprite.mask = this.photoMask;
            this.addChildAt(sprite, this.getChildIndex(this.initials) + 1);
            this.photo = sprite;
            this.showPhotoOrInitials();
        } catch {
            /* keep initials */
        }
    }
}
