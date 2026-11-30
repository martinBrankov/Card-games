import { Container, Graphics, Text } from 'pixi.js';
import { theme } from '../theme';
import { ease, tween } from '../../utils/tween';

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

/** Split an amount into chips, largest first: 132 → 100, 25, 5, 1, 1. */
export function chipsFor(amount: number): Denomination[] {
    const out: Denomination[] = [];
    let left = Math.max(0, Math.floor(amount));
    for (const d of DENOMINATIONS) {
        while (left >= d.value) {
            out.push(d);
            left -= d.value;
        }
    }
    return out;
}

/** One casino chip. Origin = center. */
export class Chip extends Container {
    readonly denomination: Denomination;

    constructor(value: number, size = 40) {
        super({ label: `Chip:${value}` });
        const d = DENOMINATIONS.find((x) => x.value === value) ?? DENOMINATIONS[DENOMINATIONS.length - 1];
        this.denomination = d;
        const r = size / 2;
        const g = new Graphics();
        g.circle(0, 2, r).fill({ color: 0x000000, alpha: 0.35 });
        g.circle(0, 0, r).fill(d.color);
        // edge stripes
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
        const t = new Text({ text: String(d.value), style: { fontFamily: theme.font, fontWeight: '800', fontSize: Math.round(size * (d.value >= 100 ? 0.3 : 0.36)), fill: d.text } });
        t.anchor.set(0.5);
        this.addChild(g, t);
    }
}

export interface ChipStackOptions {
    amount?: number;
    /** Chip diameter. Default 36. */
    chipSize?: number;
    /** Amount text under the chips. Default true. */
    showAmount?: boolean;
    /** Max chips drawn per column. Default 8. */
    maxPerColumn?: number;
}

/**
 * An amount shown as stacks of chips (one column per denomination) + the number.
 * Origin = bottom-center of the chips.
 */
export class ChipStack extends Container {
    private _amount: number;
    private shownAmount: number;
    private readonly chipSize: number;
    private readonly maxPerColumn: number;
    private readonly chips = new Container();
    private readonly text: Text | null;

    constructor(options: ChipStackOptions = {}) {
        super({ label: 'ChipStack' });
        this._amount = this.shownAmount = Math.max(0, Math.floor(options.amount ?? 0));
        this.chipSize = options.chipSize ?? 36;
        this.maxPerColumn = options.maxPerColumn ?? 8;
        this.text =
            options.showAmount ?? true
                ? new Text({ text: '', style: { fontFamily: theme.font, fontSize: 15, fontWeight: '700', fill: theme.text } })
                : null;
        this.addChild(this.chips);
        if (this.text) {
            this.text.anchor.set(0.5, 0);
            this.text.y = this.chipSize / 2 + 6;
            this.addChild(this.text);
        }
        this.rebuild();
    }

    get amount(): number {
        return this._amount;
    }

    /** Change the amount; the number counts up/down and the chips rebuild. */
    set amount(v: number) {
        const next = Math.max(0, Math.floor(v));
        if (next === this._amount) return;
        this._amount = next;
        this.rebuild();
        if (this.text) {
            const counter = { v: this.shownAmount };
            tween(counter, { v: next }, 400, ease.outQuad, () => {
                this.shownAmount = Math.round(counter.v);
                if (this.text && !this.text.destroyed) this.text.text = this.format(this.shownAmount);
            });
        }
        this.chips.scale.set(1.08);
        tween(this.chips.scale, { x: 1, y: 1 }, 200, ease.outBack);
    }

    /** Global position of the top of the stack – where flying chips should land / start. */
    topPoint(): { x: number; y: number } {
        return this.toGlobal({ x: 0, y: -this.chipSize / 2 });
    }

    private format(v: number): string {
        return `${v.toLocaleString('bg-BG')} лв`;
    }

    private rebuild(): void {
        for (const c of this.chips.removeChildren()) c.destroy({ children: true });
        // group by denomination
        const groups = new Map<number, number>();
        for (const d of chipsFor(this._amount)) groups.set(d.value, (groups.get(d.value) ?? 0) + 1);
        const cols = [...groups.entries()];
        const gap = this.chipSize * 0.9;
        const startX = (-(cols.length - 1) * gap) / 2;
        cols.forEach(([value, count], ci) => {
            const n = Math.min(count, this.maxPerColumn);
            for (let k = 0; k < n; k++) {
                const chip = new Chip(value, this.chipSize);
                chip.scale.y = 0.62; // seen at an angle
                chip.position.set(startX + ci * gap, -k * this.chipSize * 0.12);
                this.chips.addChild(chip);
            }
        });
        if (this.text && this.shownAmount === this._amount) this.text.text = this.format(this._amount);
    }
}
