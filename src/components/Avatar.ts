import { Assets, Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { theme } from './theme';

export interface AvatarOptions {
    name: string;
    /** Diameter. Default 56. */
    size?: number;
    /** Picture URL. Initials are shown until (or if not) it loads. */
    image?: string;
    /** Colored ring around the avatar (e.g. whose turn it is). */
    ring?: number | null;
    /** Small dot bottom-right: online / offline. */
    status?: 'online' | 'offline' | null;
}

const PALETTE = [0xe57373, 0xf06292, 0xba68c8, 0x9575cd, 0x7986cb, 0x64b5f6, 0x4fc3f7, 0x4db6ac, 0x81c784, 0xdce775, 0xffb74d, 0xff8a65];

function hash(s: string): number {
    let h = 0;
    for (const ch of s) h = (h * 31 + ch.codePointAt(0)!) | 0;
    return Math.abs(h);
}

export function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    const first = [...parts[0]][0] ?? '';
    const second = parts.length > 1 ? [...parts[parts.length - 1]][0] ?? '' : [...parts[0]][1] ?? '';
    return (first + second).toLocaleUpperCase();
}

/** Round avatar: picture or colored initials, optional ring and status dot. Origin = center. */
export class Avatar extends Container {
    readonly size: number;
    private _name: string;
    private _ring: number | null;
    private _status: 'online' | 'offline' | null;

    private readonly circle = new Graphics();
    private readonly initials: Text;
    private readonly ringG = new Graphics();
    private readonly statusG = new Graphics();
    private photo: Sprite | null = null;
    private readonly photoMask = new Graphics();

    constructor(options: AvatarOptions) {
        super({ label: `Avatar:${options.name}` });
        this.size = options.size ?? 56;
        this._name = options.name;
        this._ring = options.ring ?? null;
        this._status = options.status ?? null;

        this.initials = new Text({
            text: '',
            style: { fontFamily: theme.font, fontWeight: '700', fontSize: Math.round(this.size * 0.38), fill: 0xffffff },
        });
        this.initials.anchor.set(0.5);
        // photoMask is only added (as the photo's mask) once a picture loads – an unused mask would render
        this.addChild(this.ringG, this.circle, this.initials, this.statusG);
        this.draw();
        if (options.image) void this.loadImage(options.image);
    }

    get layoutWidth(): number {
        return this.size;
    }

    get layoutHeight(): number {
        return this.size;
    }

    /** Name used for initials and color. (`name`/`label` are Pixi's debug names.) */
    get displayName(): string {
        return this._name;
    }

    set displayName(v: string) {
        this._name = v;
        this.draw();
    }

    get ring(): number | null {
        return this._ring;
    }

    set ring(v: number | null) {
        this._ring = v;
        this.draw();
    }

    get status(): 'online' | 'offline' | null {
        return this._status;
    }

    set status(v: 'online' | 'offline' | null) {
        this._status = v;
        this.draw();
    }

    async loadImage(url: string): Promise<void> {
        try {
            const texture = await Assets.load<Texture>(url);
            if (this.destroyed) return;
            this.photo?.destroy();
            const sprite = new Sprite(texture);
            sprite.anchor.set(0.5);
            const scale = this.size / Math.min(texture.width, texture.height);
            sprite.scale.set(scale);
            if (!this.photoMask.parent) this.addChild(this.photoMask);
            sprite.mask = this.photoMask;
            this.addChildAt(sprite, this.getChildIndex(this.initials) + 1);
            this.photo = sprite;
            this.draw();
        } catch {
            /* keep initials */
        }
    }

    private draw(): void {
        const r = this.size / 2;
        const color = PALETTE[hash(this._name) % PALETTE.length];
        this.circle.clear().circle(0, 0, r).fill(color);
        this.photoMask.clear().circle(0, 0, r).fill(0xffffff);
        this.initials.text = initialsOf(this._name);
        this.initials.visible = !this.photo;

        this.ringG.clear();
        if (this._ring !== null) {
            this.ringG.circle(0, 0, r + 4).stroke({ width: 3, color: this._ring });
        }

        this.statusG.clear();
        if (this._status) {
            const d = r * 0.7071;
            const sr = Math.max(5, this.size * 0.12);
            this.statusG
                .circle(d, d, sr + 2)
                .fill(theme.bg)
                .circle(d, d, sr)
                .fill(this._status === 'online' ? 0x3fb950 : theme.disabledText);
        }
    }
}
