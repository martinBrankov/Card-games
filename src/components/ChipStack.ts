import { Container, type PointData } from 'pixi.js';
import { Chip, Label, chipsFor, ease, moveTo, tween, type ChipConfig, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface ChipStackConfig {
    amount: number;
    chipSize: number;
    showAmount: boolean;
    /** Show the number when the amount is 0 (false = an empty spot shows nothing). */
    showZero: boolean;
    /** Max chips drawn per column. */
    maxPerColumn: number;
    /** Text for an amount, e.g. v => `${v} лв`. */
    format: (amount: number) => string;
    /** Chip pictures per value (see Chip). */
    assets: ChipConfig['assets'];
}

export interface ChipStackCommands {
    setAmount: number;
    /** Take chips off; the stack sends `gave` with where they leave from. */
    give: number;
    /** Chips fly in from a global point, then the amount goes up. */
    receive: { amount: number; from?: PointData };
}

export interface ChipStackOutput {
    gave: { amount: number; from: PointData };
    change: number;
}

const DEFAULTS: ChipStackConfig = {
    amount: 0,
    chipSize: 36,
    showAmount: true,
    showZero: true,
    maxPerColumn: 8,
    format: (v) => `${v.toLocaleString('bg-BG')} лв`,
    assets: {},
};

const MAX_FLYING = 8;
const FLY_MS = 380;

/** An amount shown as stacks of chips + the number. Origin = bottom-center of the chips. */
export class ChipStack extends Component<ChipStackConfig, ChipStackCommands, ChipStackOutput> {
    private amount: number;
    private shownAmount: number;
    private readonly stacks = new Container();
    private readonly flying = new Container();
    private readonly amountLabel: Label;

    constructor(settings?: Settings<ChipStackConfig>, context?: ComponentContext) {
        super('ChipStack', DEFAULTS, settings, context);
        this.amount = this.shownAmount = Math.max(0, Math.floor(this.config.amount));
        this.amountLabel = this.make(Label, { size: 15, weight: '700', anchorX: 0.5 });
        this.addChild(this.stacks, this.amountLabel, this.flying);

        this.onCommand('setAmount', (v) => this.setAmount(v));
        this.onCommand('give', (n) => this.give(n));
        this.onCommand('receive', ({ amount, from }) => void this.receive(amount, from));
        this.render();
    }

    get value(): number {
        return this.amount;
    }

    /** Global point at the top of the stack – where chips land / leave. */
    topPoint(): PointData {
        return this.toGlobal({ x: 0, y: -this.config.chipSize / 2 });
    }

    private give(n: number): void {
        const amount = Math.min(Math.max(0, Math.floor(n)), this.amount);
        if (amount <= 0) return;
        const from = this.topPoint();
        this.setAmount(this.amount - amount);
        this.notify('gave', { amount, from });
    }

    private async receive(amount: number, from?: PointData): Promise<void> {
        if (from) await this.flyIn(amount, from);
        if (!this.destroyed) this.setAmount(this.amount + amount);
    }

    /** Chips fly from `from` (global) to this stack. */
    private async flyIn(amount: number, from: PointData): Promise<void> {
        const start = this.flying.toLocal(from);
        const end = this.flying.toLocal(this.topPoint());
        const values = chipsFor(amount).slice(0, MAX_FLYING);
        await Promise.all(
            values.map(async (value, i) => {
                const chip = this.make(Chip, { value, size: this.config.chipSize, assets: this.config.assets });
                chip.scale.y = 0.62;
                chip.position.set(start.x + (Math.random() - 0.5) * 10, start.y);
                this.flying.addChild(chip);
                await moveTo(chip, this.flying, { x: end.x + (Math.random() - 0.5) * 16, y: end.y + (Math.random() - 0.5) * 6 }, { delay: i * 50, duration: FLY_MS });
                chip.destroy({ children: true });
            }),
        );
    }

    private setAmount(v: number): void {
        const next = Math.max(0, Math.floor(v));
        if (next === this.amount) return;
        this.amount = next;
        this.rebuildStacks();
        this.countTo(next);
        this.stacks.scale.set(1.08);
        tween(this.stacks.scale, { x: 1, y: 1 }, 200, ease.outBack);
        this.notify('change', next);
    }

    /** The number counts up / down to the new amount. */
    private countTo(target: number): void {
        const counter = { v: this.shownAmount };
        tween(counter, { v: target }, 400, ease.outQuad, () => {
            this.shownAmount = Math.round(counter.v);
            if (!this.destroyed) this.showNumber(this.shownAmount);
        });
    }

    protected render(): void {
        this.amountLabel.y = this.config.chipSize / 2 + 6;
        this.showNumber(this.amount);
        this.rebuildStacks();
    }

    private showNumber(value: number): void {
        const { showAmount, showZero, format } = this.config;
        this.amountLabel.visible = showAmount && (showZero || value > 0);
        this.tell(this.amountLabel, 'setText', format(value));
    }

    /** One column per chip value. */
    private rebuildStacks(): void {
        for (const c of this.stacks.removeChildren()) c.destroy({ children: true });
        const counts = new Map<number, number>();
        for (const v of chipsFor(this.amount)) counts.set(v, (counts.get(v) ?? 0) + 1);
        const columns = [...counts.entries()];
        const size = this.config.chipSize;
        const gap = size * 0.9;
        const startX = (-(columns.length - 1) * gap) / 2;
        columns.forEach(([value, count], ci) => {
            for (let k = 0; k < Math.min(count, this.config.maxPerColumn); k++) {
                const chip = this.make(Chip, { value, size, assets: this.config.assets });
                chip.scale.y = 0.62; // seen at an angle
                chip.position.set(startX + ci * gap, -k * size * 0.12);
                this.stacks.addChild(chip);
            }
        });
    }
}
