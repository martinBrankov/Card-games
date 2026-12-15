import { Container, type PointData } from 'pixi.js';
import { Chip, DENOMINATIONS, ease, moveTo } from '../../elements';
import type { ComponentContext } from './Component';

export interface Wager {
    amount: number;
    /** Global destination of the pot, independent of the seat's scale. */
    to: PointData;
}

/** Compact balance beside a portrait or a bank plate. Animation never changes game balances. */
export class BetChips extends Container {
    private readonly pile = new Container();
    private amount = -1;

    constructor(private readonly context: ComponentContext) {
        super();
        this.eventMode = 'none';
        this.addChild(this.pile);
    }

    private chip(amount: number): Chip {
        const value = DENOMINATIONS.find((d) => d.value <= amount)?.value ?? 1;
        const chip = this.context.create(Chip, { value, size: 20 });
        chip.scale.y = 0.62;
        return chip;
    }

    show(amount: number): void {
        if (this.amount === amount) return;
        this.amount = amount;
        for (const child of this.pile.removeChildren()) child.destroy({ children: true });
        const count = Math.min(7, Math.ceil(Math.log2(1 + Math.max(0, amount))));
        for (let i = 0; i < count; i++) {
            const chip = this.chip(amount / (count - i));
            this.pile.addChild(chip);
            chip.y = -i * 2.4;
        }
    }

    send({ amount, to }: Wager): void {
        if (!(amount > 0)) return;
        const target = this.toLocal(to);
        const count = Math.min(4, Math.ceil(Math.log2(1 + amount)));
        for (let i = 0; i < count; i++) {
            const chip = this.chip(amount / count);
            this.addChild(chip);
            chip.position.set(0, -i * 3);
            void moveTo(chip, this, { x: target.x, y: target.y - i * 3 }, { duration: 420, delay: i * 52, easing: ease.inOutQuad })
                .then(() => { if (!chip.destroyed) chip.destroy({ children: true }); });
        }
    }
}
