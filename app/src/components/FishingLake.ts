import { SpriteLayer } from './base/SpriteLayer';
import { Graphics, Rectangle, type FederatedPointerEvent } from 'pixi.js';
import { type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface LakeFishLook {
    size: number;
    colour: number;
    /** A boot lies on the bottom instead of swimming. */
    boot?: boolean;
    image?: string | null;
}

export interface FishingLakeConfig {
    width: number;
    height: number;
    surface: number;
    bottom: number;
    /** The rod's tip. */
    tip: { x: number; y: number };
    /** How each kind of fish looks (by its index). */
    kinds: LakeFishLook[];
    assets: {
        fishingLakeImage: string | null;
        fishingFishImage: string | null;
        fishingFloatImage: string | null;
        fishingBoatImage: string | null;
        fishingBootImage: string | null;
        backgroundFishingImage: string | null;
        sky: number;
        sun: number;
        water: number;
        deep: number;
        sand: number;
        weed: number;
        boat: number;
        angler: number;
        line: number;
        bobber: number;
        meter: number;
        safe: number;
        danger: number;
    };
}

export interface FishingLakeState {
    landed?: number;
    fish: { x: number; y: number; dir: number; kind: number }[];
    hook: { x: number; y: number; state: 'none' | 'sinking' | 'waiting' | 'hooked' };
    bite: 'none' | 'nibble' | 'bite';
    /** The fight's tension (0–1), or null. */
    tension: number | null;
    /** The time, s (waves, bobbing). */
    time: number;
}

export interface FishingLakeCommands {
    setState: FishingLakeState;
    setViewport: { left: number; width: number; bottom: number };
    setInteractive: boolean;
}

export interface FishingLakeOutput {
    press: { x: number; y: number };
    release: void;
}

const DEFAULTS: FishingLakeConfig = {
    width: 360,
    height: 520,
    surface: 110,
    bottom: 500,
    tip: { x: 300, y: 70 },
    kinds: [],
    assets: {
        fishingLakeImage: null,
        fishingFishImage: null,
        fishingFloatImage: null,
        fishingBoatImage: null,
        fishingBootImage: null,
        backgroundFishingImage: null,
        sky: 0xbfe3f5,
        sun: 0xffe082,
        water: 0x2f7fb3,
        deep: 0x123d5c,
        sand: 0xc2a56e,
        weed: 0x2e7d32,
        boat: 0x8d5a2b,
        angler: 0x37474f,
        line: 0xf5f5f5,
        bobber: 0xe53935,
        meter: 0x263238,
        safe: 0x66bb6a,
        danger: 0xe53935,
    },
};

/**
 * A lake seen from the side (Риболов): sky, a boat with the angler and his rod, the water darker with depth, weeds
 * and sand on the bottom, fish of their kinds, the line to the hook with a float that dips at a nibble and goes
 * under at a bite, and during a fight a tension meter. The game sends the whole state every frame; presses and
 * releases are reported. Origin = top-left.
 */
export class FishingLake extends Component<FishingLakeConfig, FishingLakeCommands, FishingLakeOutput> {
    private readonly back = new Graphics();
    private readonly swimmers = new SpriteLayer();
    private viewport?: FishingLakeCommands['setViewport'];
    private readonly life = new Graphics();
    private tapsOn = true;

    constructor(settings?: Settings<FishingLakeConfig>, context?: ComponentContext) {
        super('FishingLake', DEFAULTS, settings, context);
        this.addChild(this.back, this.swimmers, this.life);
        this.onCommand('setViewport', (v) => { this.viewport = v; this.render(); });
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => {
            if (!this.tapsOn) return;
            const p = this.toLocal(e.global);
            this.notify('press', { x: p.x, y: p.y });
        });
        this.on('pointerup', () => this.notify('release'));
        this.on('pointerupoutside', () => this.notify('release'));
        this.onCommand('setState', (state) => this.draw(state));
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.width;
    }

    get layoutHeight(): number {
        return this.config.height;
    }

    protected render(): void {
        const { width, height, surface, bottom, tip, assets } = this.config;
        const g = this.back.clear();
        const area = this.viewport ?? { left: 0, width, bottom: height };
        if (!this.loadedTexture(assets.backgroundFishingImage)) {
            g.rect(area.left, 0, area.width, surface).fill(assets.sky);
            g.circle(52, 40, 20).fill(assets.sun);
        }
        // the water, darker band by band
        const bands = 8;
        for (let k = 0; k < bands; k++) {
            const y0 = surface + ((bottom - surface) / bands) * k;
            const mix = k / (bands - 1);
            const r = ((assets.water >> 16) & 255) * (1 - mix) + ((assets.deep >> 16) & 255) * mix;
            const gg = ((assets.water >> 8) & 255) * (1 - mix) + ((assets.deep >> 8) & 255) * mix;
            const b = (assets.water & 255) * (1 - mix) + (assets.deep & 255) * mix;
            g.rect(area.left, y0, area.width, (bottom - surface) / bands + 1).fill((Math.round(r) << 16) | (Math.round(gg) << 8) | Math.round(b));
        }
        const lake = this.loadedTexture(assets.fishingLakeImage);
        if (lake) {
            const scale = Math.max(area.width / lake.width, (area.bottom - surface) / lake.height);
            g.texture(lake, 0xb5d5e0, area.left + (area.width - lake.width * scale) / 2, surface, lake.width * scale, lake.height * scale);
        } else {
            g.rect(area.left, bottom, area.width, area.bottom - bottom).fill(assets.sand);
            for (let x = 16; x < width; x += 47) g.moveTo(x, bottom).quadraticCurveTo(x - 8, bottom - 26, x + 3, bottom - 48).stroke({ color: assets.weed, width: 3, alpha: 0.8 });
        }
        // the boat and the angler with his rod
        const boat = this.loadedTexture(assets.fishingBoatImage);
        if (boat) g.texture(boat, 0xffffff, width - 146, surface - 72, 146, 76);
        else {
            g.moveTo(tip.x - 60, surface - 18).lineTo(width + 4, surface - 18).lineTo(width - 6, surface + 4).lineTo(tip.x - 48, surface + 4).closePath().fill(assets.boat);
            g.roundRect(width - 42, surface - 58, 18, 40, 6).fill(assets.angler);
            g.circle(width - 33, surface - 66, 9).fill(0xd7a27c);
        }
        g.moveTo(width - (boat ? 74 : 36), surface - 46).lineTo(tip.x, tip.y).stroke({ color: 0x5d4037, width: 3, cap: 'round' });
        this.hitArea = new Rectangle(0, 0, width, height);
    }

    private draw(s: FishingLakeState): void {
        const { surface, tip, kinds, assets, width } = this.config;
        const g = this.life.clear();
        this.swimmers.beginFrame();
        // small waves on the surface
        for (let x = 0; x < width; x += 24) {
            const y = surface + Math.sin(s.time * 2 + x * 0.05) * 1.5;
            g.moveTo(x, y).quadraticCurveTo(x + 6, y - 3, x + 12, y).stroke({ color: 0xffffff, width: 1.2, alpha: 0.5 });
        }
        for (const f of s.fish) {
            const look = kinds[f.kind] ?? { size: 30, colour: 0x90a4ae };
            if (look.boot) this.boot(g, f.x, f.y, look.size, look.colour);
            else this.fishShape(g, f.x, f.y, f.dir, look.size, look.colour, look.image);
        }
        if (s.hook.state === 'none') {
            const look = s.landed === undefined ? null : kinds[s.landed];
            const y = tip.y + (look ? 42 : 24);
            g.moveTo(tip.x, tip.y).lineTo(tip.x, y).stroke({ color: assets.line, width: 1.5 });
            if (look?.boot) this.boot(g, tip.x, y, look.size, look.colour);
            else if (look) {
                const size = Math.max(look.size, 54);
                this.fishShape(g, tip.x - size * 0.45, y, 1, size, look.colour, look.image);
            }
            else g.arc(tip.x - 3, y, 3, 0, Math.PI).stroke({ color: assets.line, width: 1.5 });
            return;
        }
        const hooked = s.hook.state === 'hooked';
        const float = { x: s.hook.x, y: surface - 2 + Math.sin(s.time * 3) * 1.2 + (s.bite === 'nibble' ? Math.abs(Math.sin(s.time * 14)) * 4 : s.bite === 'bite' ? 12 : 0) };
        // the line: a sag that tightens with the tension
        const end = hooked ? { x: s.hook.x, y: s.hook.y } : float;
        const sag = hooked ? 40 * (1 - Math.min(1, s.tension ?? 0)) : 24;
        g.moveTo(tip.x, tip.y).quadraticCurveTo((tip.x + end.x) / 2, Math.max(tip.y, end.y) + sag * 0.4, end.x, end.y).stroke({ color: assets.line, width: 1.2, alpha: 0.9 });
        if (!hooked) {
            g.moveTo(float.x, float.y).lineTo(s.hook.x, s.hook.y).stroke({ color: assets.line, width: 1, alpha: 0.7 });
            const bobber = this.loadedTexture(assets.fishingFloatImage);
            if (bobber) g.texture(bobber, 0xffffff, float.x - 4, float.y - 14, 8, 28);
            else g.ellipse(float.x, float.y, 4, 7).fill(assets.bobber).stroke({ color: 0xffffff, width: 1 });
            g.moveTo(s.hook.x, s.hook.y - 4).lineTo(s.hook.x, s.hook.y + 3).arc(s.hook.x - 3, s.hook.y + 3, 3, 0, Math.PI).stroke({ color: 0xcfd8dc, width: 1.5 });
        }
        if (s.tension !== null) {
            const x = 12;
            const top = surface + 20;
            const h = 160;
            g.roundRect(x, top, 14, h, 6).fill({ color: assets.meter, alpha: 0.85 });
            g.rect(x + 2, top + 2, 10, h * 0.18).fill({ color: assets.danger, alpha: 0.4 });
            const t = Math.min(1, s.tension);
            const colour = t > 0.82 ? assets.danger : t > 0.6 ? 0xffb300 : assets.safe;
            g.roundRect(x + 2, top + h - 2 - (h - 4) * t, 10, (h - 4) * t, 4).fill(colour);
        }
    }

    private fishShape(g: Graphics, x: number, y: number, dir: number, size: number, colour: number, image?: string | null): void {
        const fish = this.loadedTexture(image) ?? this.loadedTexture(this.config.assets.fishingFishImage);
        if (fish) {
            const tint = image ? 0xffffff : ((colour & 0xfefefe) >> 1) + 0x808080;
            const length = size * 1.18;
            this.swimmers.place(fish, x, y, dir * length, length * fish.height / fish.width, 0.57).tint = tint;
            return;
        }
        const half = size / 2;
        const h = size * 0.36;
        g.ellipse(x, y, half, h / 2 + 2).fill(colour).stroke({ color: 0x000000, width: 1, alpha: 0.3 });
        g.poly([x - dir * half * 0.8, y, x - dir * (half + size * 0.28), y - h * 0.55, x - dir * (half + size * 0.28), y + h * 0.55]).fill(colour);
        g.circle(x + dir * half * 0.55, y - h * 0.12, Math.max(1.5, size * 0.05)).fill(0x111111);
        g.ellipse(x, y + h * 0.15, half * 0.6, h * 0.18).fill({ color: 0xffffff, alpha: 0.18 });
    }

    private boot(g: Graphics, x: number, y: number, size: number, colour: number): void {
        const boot = this.loadedTexture(this.config.assets.fishingBootImage);
        if (boot) {
            g.texture(boot, 0xffffff, x - size / 2, y - size / 2, size, size);
            return;
        }
        g.poly([x - size * 0.4, y - size * 0.5, x - size * 0.05, y - size * 0.5, x, y, x + size * 0.5, y + size * 0.05, x + size * 0.5, y + size * 0.25, x - size * 0.4, y + size * 0.25]).fill(colour).stroke({ color: 0x3e2723, width: 1 });
    }
}
