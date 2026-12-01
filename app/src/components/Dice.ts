import { Container, Graphics, Sprite } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';

export interface DiceConfig {
    /** Size of one die, px. */
    size: number;
    gap: number;
    assets: {
        /** Face pictures 1 … 6 (asset aliases); missing faces are drawn. */
        faces: Partial<Record<number, string>>;
    };
}

export interface DiceCommands {
    /** Show these values (a double shows 4 dice); `roll` tumbles them first. */
    show: { values: number[]; roll?: boolean };
    /** Dim the dice already played (true = used), in order. */
    setUsed: boolean[];
    hide: void;
}

export interface DiceOutput {
    /** The tumble finished. */
    landed: number[];
}

const ROLL_MS = 520;
const FLIPS = 6;

const DEFAULTS: DiceConfig = { size: 44, gap: 10, assets: { faces: {} } };

/** Dice: shows values as face pictures, tumbles when rolled, dims the ones played. Origin = centre. */
export class Dice extends Component<DiceConfig, DiceCommands, DiceOutput> {
    private readonly row = new Container({ label: 'dice' });
    private dice: Container[] = [];
    private values: number[] = [];

    constructor(settings?: Settings<DiceConfig>, context?: ComponentContext) {
        super('Dice', DEFAULTS, settings, context);
        this.addChild(this.row);
        this.eventMode = 'none';
        this.onCommand('show', ({ values, roll }) => void this.showValues(values, roll ?? false));
        this.onCommand('setUsed', (used) => this.dice.forEach((d, i) => (d.alpha = used[i] ? 0.35 : 1)));
        this.onCommand('hide', () => {
            this.values = [];
            this.render();
        });
        this.render();
    }

    private async showValues(values: number[], roll: boolean): Promise<void> {
        this.values = values;
        this.render();
        if (!roll) return;
        for (let i = 0; i < FLIPS; i++) {
            this.dice.forEach((d) => this.face(d, 1 + Math.floor(Math.random() * 6)));
            this.dice.forEach((d) => (d.rotation = (Math.random() - 0.5) * 0.8));
            await new Promise((r) => setTimeout(r, ROLL_MS / FLIPS));
            if (this.destroyed) return;
        }
        this.dice.forEach((d, i) => {
            this.face(d, this.values[i]);
            void tween(d, { rotation: (i % 2 ? 1 : -1) * 0.12 }, 120, ease.outQuad);
        });
        this.notify('landed', this.values);
    }

    /** Put a face on a die. */
    private face(die: Container, value: number): void {
        const { size, assets } = this.config;
        for (const c of die.removeChildren()) c.destroy();
        const alias = assets.faces[value];
        const texture = alias ? this.context.assets.texture(alias) : null;
        if (texture) {
            const s = new Sprite(texture);
            s.anchor.set(0.5);
            s.setSize(size, size);
            die.addChild(s);
            return;
        }
        const g = new Graphics().roundRect(-size / 2, -size / 2, size, size, size * 0.18).fill(0xf6efdf).stroke({ color: 0x8a7b5a, width: 1.5 });
        const pip = (x: number, y: number) => g.circle(x * size * 0.27, y * size * 0.27, size * 0.08).fill(0x1d1d1d);
        const layout: Record<number, [number, number][]> = {
            1: [[0, 0]],
            2: [[-1, -1], [1, 1]],
            3: [[-1, -1], [0, 0], [1, 1]],
            4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
            5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
            6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
        };
        (layout[value] ?? []).forEach(([x, y]) => pip(x, y));
        die.addChild(g);
    }

    protected render(): void {
        const { size, gap } = this.config;
        for (const d of this.row.removeChildren()) d.destroy({ children: true });
        this.dice = this.values.map((v, i) => {
            const die = new Container();
            this.face(die, v);
            die.rotation = (i % 2 ? 1 : -1) * 0.12;
            this.row.addChild(die);
            return die;
        });
        const total = this.values.length * size + (this.values.length - 1) * gap;
        this.dice.forEach((d, i) => d.position.set(-total / 2 + size / 2 + i * (size + gap), 0));
    }
}
