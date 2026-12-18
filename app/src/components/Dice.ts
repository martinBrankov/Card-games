import { Container, Graphics, Matrix, Sprite } from 'pixi.js';
import type { Settings } from '../elements';
import { diePose, faceValues } from './diceMotion';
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
    /** A new die size (e.g. on a felt that grew); a roll in flight goes on at the new size. */
    setSize: number;
}

export interface DiceOutput {
    /** The tumble finished. */
    landed: number[];
}

const ROLL_MS = 610;
const DEFAULTS: DiceConfig = { size: 44, gap: 10, assets: { faces: {} } };

interface Die {
    root: Container;
    cube: Container;
    shadow: Graphics;
    faces: Container[];
    variation: number;
}

/** Six textured planes per die, projected directly into the scene. Origin = centre of the row. */
export class Dice extends Component<DiceConfig, DiceCommands, DiceOutput> {
    private readonly row = new Container({ label: 'dice' });
    private readonly matrix = new Matrix();
    private dice: Die[] = [];
    private values: number[] = [];
    private frame: number | null = null;
    private started = 0;
    private progress = 1;

    constructor(settings?: Settings<DiceConfig>, context?: ComponentContext) {
        super('Dice', DEFAULTS, settings, context);
        this.addChild(this.row);
        this.eventMode = 'none';
        this.onCommand('show', ({ values, roll }) => this.showValues(values, !!roll));
        this.onCommand('setUsed', (used) => this.dice.forEach((d, i) => (d.root.alpha = used[i] ? 0.35 : 1)));
        this.onCommand('hide', () => this.showValues([], false));
        this.onCommand('setSize', (size) => {
            if (size !== this.config.size) this.configure({ size });
        });
        this.addSubscription(() => this.stopRoll());
        this.render();
    }

    private stopRoll(): void {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    private showValues(values: number[], roll: boolean): void {
        this.stopRoll();
        this.values = [...values];
        this.started = performance.now();
        this.progress = !roll || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 1 : 0;
        this.render();
        if (roll) {
            // Even reduced motion must land asynchronously: the game queues the move after the roll.
            const tick = (now: number) => {
                if (this.progress < 1) {
                    // Keep the airborne pose visible even if the device missed the first frames.
                    const elapsed = Math.max(0, now - this.started) / ROLL_MS;
                    this.progress = this.progress < 0.1 && elapsed > 0.58 ? 0.29 : Math.min(1, elapsed);
                    this.positionDice(this.progress);
                }
                if (this.progress < 1) this.frame = requestAnimationFrame(tick);
                else {
                    this.frame = null;
                    this.notify('landed', [...this.values]);
                }
            };
            this.frame = requestAnimationFrame(tick);
        }
    }

    /** Put a face on a die. */
    private face(die: Container, value: number): void {
        const { size, assets } = this.config;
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

    /** Project only the camera-facing plane of each opposing pair. Tint follows the rotated normal. */
    private positionDice(progress: number): void {
        const { size, gap } = this.config;
        const count = this.dice.length;
        this.dice.forEach(({ root, cube, shadow, faces, variation }, i) => {
            const { x, y, height, axes } = diePose(progress, i, count, variation);
            root.position.set((i - (count - 1) / 2) * (size + gap) + x * size, y * size);
            cube.y = -height * size * 0.68;
            cube.scale.set(0.86 + 0.06 * height);
            shadow.position.set(size * (0.04 + height * 0.16), size * 0.32);
            shadow.alpha = 0.95 / (1 + 1.2 * height);
            shadow.scale.set(1 + height * 0.26);

            axes.forEach((normal, k) => {
                const u = axes[(k + 1) % 3], v = axes[(k + 2) % 3];
                const sign = normal.z > 0 ? 1 : -1;
                const front = faces[k * 2], back = faces[k * 2 + 1];
                front.visible = sign > 0;
                back.visible = sign < 0;
                const face = sign > 0 ? front : back;
                const radius = sign * size * 0.43;
                face.setFromMatrix(this.matrix.set(sign * u.x, sign * u.y, v.x, v.y, normal.x * radius, normal.y * radius));
                const light = sign * (normal.z - 0.26 * normal.x - 0.38 * normal.y);
                face.tint = Math.round(255 * Math.min(1, 0.58 + 0.47 * light)) * 0x010101;
            });
        });
    }

    protected render(): void {
        const { size } = this.config;
        for (const d of this.row.removeChildren()) d.destroy({ children: true });
        this.dice = this.values.map((value, i) => {
            const root = this.row.addChild(new Container());
            const shadow = root.addChild(new Graphics());
            for (let j = 0; j < 5; j++) {
                shadow.ellipse(0, 0, size * (0.6 - j * 0.055), size * (0.26 - j * 0.028)).fill({ color: 0x140b04, alpha: 0.15 });
            }
            const cube = root.addChild(new Container());
            const faces = faceValues(value).map((n) => {
                const plane = cube.addChild(new Container({ label: `face-${n}` }));
                this.face(plane, n);
                return plane;
            });
            const variation = 0.5 + 0.5 * Math.sin(this.started + i * 2.4);
            return { root, cube, shadow, faces, variation };
        });
        this.positionDice(this.progress);
    }
}
