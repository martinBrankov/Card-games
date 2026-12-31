import { Container, Graphics, Matrix, Sprite } from 'pixi.js';
import { ease, tween, type Settings, type TweenHandle } from '../elements';
import { diePose, faceValues } from './diceMotion';
import { Component, type ComponentContext } from './base/Component';

export interface DiceConfig {
    /** Size of one die, px. */
    size: number;
    gap: number;
    /** Solid white resin with recessed pips, lit as a single cube. */
    whiteResin?: boolean;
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
    /** Slide to the place it has just been put at from where it was: that place in its own coordinates, and the size there. */
    glideFrom: { x: number; y: number; scale: number; ms: number };
}

export interface DiceOutput {
    /** The tumble finished. */
    landed: number[];
}

const ROLL_MS = 610;
const RESIN_TINT = 0xfff5d6;
const DEFAULTS: DiceConfig = { size: 44, gap: 10, assets: { faces: {} } };

interface Die {
    root: Container;
    cube: Container;
    shadow: Graphics;
    core?: Graphics;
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
    private glides: TweenHandle[] = [];

    constructor(settings?: Settings<DiceConfig>, context?: ComponentContext) {
        super('Dice', DEFAULTS, settings, context);
        this.addChild(this.row);
        this.eventMode = 'none';
        this.onCommand('show', ({ values, roll }) => this.showValues(values, !!roll));
        this.onCommand('setUsed', (used) => this.dice.forEach((d, i) => {
            if (this.config.whiteResin) d.cube.tint = used[i] ? 0xbdb7a7 : RESIN_TINT;
            else d.root.alpha = used[i] ? 0.35 : 1;
        }));
        this.onCommand('hide', () => this.showValues([], false));
        this.onCommand('setSize', (size) => {
            if (size !== this.config.size) this.configure({ size });
        });
        this.onCommand('glideFrom', ({ x, y, scale, ms }) => {
            this.stopGlide();
            this.row.position.set(x, y);
            this.row.scale.set(scale);
            this.glides = [tween(this.row, { x: 0, y: 0 }, ms, ease.inOutQuad), tween(this.row.scale, { x: 1, y: 1 }, ms, ease.inOutQuad)];
        });
        this.addSubscription(() => (this.stopRoll(), this.stopGlide()));
        this.render();
    }

    private stopRoll(): void {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    private stopGlide(): void {
        for (const glide of this.glides) glide.stop();
        this.glides = [];
        if (this.row.destroyed) return;
        this.row.position.set(0);
        this.row.scale.set(1);
    }

    private showValues(values: number[], roll: boolean): void {
        this.stopRoll();
        this.stopGlide();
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
        const g = new Graphics();
        const white = this.config.whiteResin;
        if (white) {
            // Shallow bevel, with the brightest reflection along the upper edge.
            const rim = (inset: number, dy: number, color: number) => {
                const w = size * (1 - 2 * inset);
                g.roundRect(-w / 2, -w / 2 + dy * size, w, w, size * (0.15 - inset * 0.6)).fill(color);
            };
            rim(0, 0, 0xc3cad1);
            rim(0.012, -0.012, 0xe7ebee);
            rim(0.025, -0.018, 0xffffff);
            rim(0.059, 0.004, 0xf6f7f8);
            rim(0.095, 0.014, 0xfcfcfc);
        } else {
            g.roundRect(-size / 2, -size / 2, size, size, size * 0.18).fill(0xf6efdf).stroke({ color: 0x8a7b5a, width: 1.5 });
        }
        const pip = (col: number, row: number) => {
            const x = col * size * 0.27, y = row * size * 0.27;
            if (white) {
                g.circle(x, y + size * 0.012, size * 0.1).fill(0xffffff);
                g.circle(x, y - size * 0.008, size * 0.093).fill(0xb5bdc6);
                g.circle(x, y, size * 0.082).fill(0x10141b);
                g.circle(x + size * 0.012, y + size * 0.035, size * 0.032).fill(0x343b45);
            } else g.circle(x, y, size * 0.08).fill(0x1d1d1d);
        };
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
        this.dice.forEach(({ root, cube, shadow, core, faces, variation }, i) => {
            const { x, y, height, axes } = diePose(progress, i, count, variation);
            root.position.set((i - (count - 1) / 2) * (size + gap) + x * size, y * size);
            cube.y = -height * size * 0.68;
            cube.scale.set(0.86 + 0.06 * height);
            shadow.position.set(size * (0.04 + height * 0.16), size * 0.32);
            shadow.alpha = 0.95 / (1 + 1.2 * height);
            shadow.scale.set(1 + height * 0.26);

            // The three rounded planes meet at the nearest corner. Fill the bevel
            // behind them so the felt never shows through as the die turns.
            if (core) {
                let x = 0, y = 0;
                for (const axis of axes) {
                    const offset = (axis.z > 0 ? 1 : -1) * size * 0.42;
                    x += axis.x * offset;
                    y += axis.y * offset;
                }
                core.clear().circle(x, y, size * 0.085).fill(0xcfd4d9);
            }
            axes.forEach((normal, k) => {
                const u = axes[(k + 1) % 3], v = axes[(k + 2) % 3];
                const sign = normal.z > 0 ? 1 : -1;
                const front = faces[k * 2], back = faces[k * 2 + 1];
                front.visible = sign > 0;
                back.visible = sign < 0;
                const face = sign > 0 ? front : back;
                const white = this.config.whiteResin;
                const radius = sign * size * (white ? 0.475 : 0.43);
                if (white) face.zIndex = Math.abs(normal.z);
                face.setFromMatrix(this.matrix.set(sign * u.x, sign * u.y, v.x, v.y, normal.x * radius, normal.y * radius));
                const light = sign * (normal.z - 0.26 * normal.x - 0.38 * normal.y);
                const brightness = white ? 0.81 + 0.23 * light : 0.58 + 0.47 * light;
                face.tint = Math.round(255 * Math.min(1, brightness)) * 0x010101;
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
            if (this.config.whiteResin) cube.tint = RESIN_TINT;
            const core = this.config.whiteResin ? cube.addChild(new Graphics()) : undefined;
            const faces = faceValues(value).map((n) => {
                const plane = cube.addChild(new Container({ label: `face-${n}` }));
                this.face(plane, n);
                return plane;
            });
            const variation = 0.5 + 0.5 * Math.sin(this.started + i * 2.4);
            return { root, cube, shadow, core, faces, variation };
        });
        this.positionDice(this.progress);
    }
}
