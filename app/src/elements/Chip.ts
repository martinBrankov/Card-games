import { Graphics, Sprite, Text, Texture } from 'pixi.js';
import { Element, type Settings } from './base/Element';
import type { ElementContext } from './base/context';

export interface Denomination {
    value: number;
    color: number;
    edge: number;
    text: number;
}

/** Chip values, largest first. */
export const DENOMINATIONS: Denomination[] = [
    { value: 500, color: 0x7e57c2, edge: 0xffffff, text: 0xffffff },
    { value: 100, color: 0x263238, edge: 0xf5b642, text: 0xffffff },
    { value: 25, color: 0x2e7d32, edge: 0xffffff, text: 0xffffff },
    { value: 5, color: 0xc62828, edge: 0xffffff, text: 0xffffff },
    { value: 1, color: 0xeceff1, edge: 0x1565c0, text: 0x1565c0 },
];

/** Split an amount into chip values, largest first: 132 → 100, 25, 5, 1, 1. */
export function chipsFor(amount: number, denominations: Denomination[] = DENOMINATIONS): number[] {
    const out: number[] = [];
    let left = Math.max(0, Math.floor(amount));
    for (const d of denominations) {
        while (left >= d.value) {
            out.push(d.value);
            left -= d.value;
        }
    }
    return out;
}

export interface ChipConfig {
    value: number;
    /** Diameter. */
    size: number;
    denominations: Denomination[];
    /** Pictures per value (asset alias / URL / Texture). Missing ones are drawn. */
    assets: Record<string, string | Texture>;
}

export interface ChipCommands {
    setValue: number;
}

export type ChipOutput = object;

const DEFAULTS: ChipConfig = { value: 1, size: 40, denominations: DENOMINATIONS, assets: {} };

/** One casino chip. Origin = center. */
export class Chip extends Element<ChipConfig, ChipCommands, ChipOutput> {
    constructor(settings?: Settings<ChipConfig>, context?: ElementContext) {
        super('Chip', DEFAULTS, settings, context);
        this.onCommand('setValue', (value) => this.configure({ value }));
        this.render();
    }

    get value(): number {
        return this.config.value;
    }

    protected render(): void {
        for (const c of this.removeChildren()) c.destroy();
        const r = this.config.size / 2;
        const edge = new Graphics();
        for (let i = 5; i > 0; i--) edge.circle(r * 0.09, r * 0.28, r * (0.9 + i * 0.065)).fill({ color: 0x080304, alpha: 0.085 });
        edge.circle(0, r * 0.21, r).fill(0x291e17).circle(0, r * 0.14, r).fill(this.denomination().color);
        for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3;
            edge.moveTo(0, r * 0.14).arc(0, r * 0.14, r, a - 0.18, a + 0.18).fill(this.denomination().edge);
        }
        edge.circle(0, r * 0.14, r).fill({ color: 0x120714, alpha: 0.38 });
        this.addChild(edge);
        if (this.addPicture()) return;
        this.drawChip();
    }

    private denomination(): Denomination {
        const list = this.config.denominations;
        return list.find((d) => d.value === this.config.value) ?? list[list.length - 1];
    }

    private addPicture(): boolean {
        const ref = this.config.assets[String(this.config.value)];
        if (!ref) return false;
        const texture = ref instanceof Texture ? ref : this.context.assets.texture(ref);
        if (!texture) return false;
        const sprite = new Sprite(texture);
        sprite.anchor.set(0.5);
        sprite.width = sprite.height = this.config.size;
        this.addChild(sprite);
        return true;
    }

    private drawChip(): void {
        const d = this.denomination();
        const size = this.config.size;
        const r = size / 2;
        const g = new Graphics();
        g.circle(0, 2, r).fill({ color: 0x000000, alpha: 0.35 });
        g.circle(0, 0, r).fill(d.color);
        for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2;
            g.moveTo(Math.cos(a - 0.18) * r, Math.sin(a - 0.18) * r)
                .arc(0, 0, r, a - 0.18, a + 0.18)
                .lineTo(Math.cos(a + 0.18) * r * 0.78, Math.sin(a + 0.18) * r * 0.78)
                .arc(0, 0, r * 0.78, a + 0.18, a - 0.18, true)
                .closePath()
                .fill(d.edge);
        }
        g.circle(0, 0, r * 0.62).fill(d.color).stroke({ width: 1.5, color: d.edge, alpha: 0.7 });
        const t = new Text({
            text: String(d.value),
            style: { fontFamily: this.context.theme.font, fontWeight: '800', fontSize: Math.round(size * (d.value >= 100 ? 0.3 : 0.36)), fill: d.text },
        });
        t.anchor.set(0.5);
        this.addChild(g, t);
    }
}
