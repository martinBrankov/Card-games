import { Container, FillGradient, Graphics, isWebGLSupported, MeshSimple, type Texture } from 'pixi.js';

/** Cross sections in picture pixels, ordered downstream. Split the strip at bridges and rocks. */
interface Current {
    vertical?: boolean;
    fall?: boolean;
    speed: number;
    banks: [distance: number, near: number, far: number][];
}

export interface WaterScene {
    width: number;
    height: number;
    channels: Current[];
    pools: [x: number, y: number, radius: number, kind: 'waterfall' | 'eddy'][];
}

const columns = 8;
const { sin, cos, PI } = Math;

function section({ banks }: Current, at: number) {
    let i = 1;
    while (i < banks.length - 1 && at > banks[i][0]) i++;
    const [a, l, r] = banks[i - 1];
    const [b, u, v] = banks[i];
    const t = (at - a) / (b - a);
    return [l + (u - l) * t, r + (v - r) * t];
}

/** Reuse the board texture. Only vertices inside a water channel can move. */
function surface(scene: WaterScene, texture: Texture) {
    const xy: number[] = [],
        uv: number[] = [],
        indices: number[] = [];
    const waves: { index: number; phase: number; rate: number; amplitude: number; vertical: boolean }[] = [];
    for (const channel of scene.channels) {
        const { banks, vertical = false, fall, speed } = channel;
        const start = banks[0][0],
            end = banks[banks.length - 1][0];
        let first = true;
        for (let i = 1; i < banks.length; i++) {
            const from = banks[i - 1][0],
                length = banks[i][0] - from;
            const steps = Math.ceil(length / (fall ? 5 : 9));
            for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
                const along = from + (length * k) / steps;
                const [lo, hi] = section(channel, along);
                for (let j = 0; j <= columns; j++) {
                    const fraction = j / columns;
                    const across = lo + (hi - lo) * fraction;
                    const x = vertical ? across : along,
                        y = vertical ? along : across;
                    const n = xy.length / 2;
                    xy.push(x, y);
                    uv.push(x / scene.width, y / scene.height);
                    if (!first && j > 0) indices.push(n - columns - 2, n - 1, n, n - columns - 2, n, n - columns - 1);
                    if (j === 0 || j === columns || along === start || along === end) continue;
                    const fade = Math.min(1, (along - start) / 15, (end - along) / 15, (hi - lo) / 36);
                    const frequency = fall ? 0.105 : 0.083;
                    waves.push({
                        index: n * 2,
                        phase: along * frequency + sin(across * 0.16) * 1.3,
                        rate: speed * frequency,
                        amplitude: fade * sin(PI * fraction) * (fall ? 4.6 : 3.2),
                        vertical,
                    });
                }
                first = false;
            }
        }
    }
    const mesh = new MeshSimple({ texture, vertices: new Float32Array(xy), uvs: new Float32Array(uv), indices: new Uint32Array(indices) });
    mesh.autoUpdate = false;
    const vertices = mesh.vertices;
    function ripple(time: number) {
        for (const { index, phase, rate, amplitude, vertical } of waves) {
            const angle = phase - time * rate;
            const drift = amplitude * sin(angle);
            const sway = amplitude * 0.42 * cos(angle * 1.63 + phase);
            vertices[index] = xy[index] + (vertical ? sway : drift);
            vertices[index + 1] = xy[index + 1] + (vertical ? drift : sway);
        }
        mesh.geometry.getBuffer('aPosition').update();
    }
    return { mesh, ripple };
}

/** Short reflections drift locally, then fade before a new one appears. Falls keep their continuous streaks. */
function glints(g: Graphics, channel: Current, time: number) {
    const { banks, vertical, fall, speed } = channel;
    const start = banks[0][0],
        span = banks[banks.length - 1][0] - start;
    const count = Math.ceil(span / (fall ? 4 : 14));
    for (let i = 0; i < count; i++) {
        let distance: number, length: number, side: number, fade: number;
        if (fall) {
            const phase = (i * 0.618 + (time * speed * (0.9 + 0.15 * sin(i * 7))) / span) % 1;
            distance = start + span * phase * (0.5 + 0.5 * phase);
            length = Math.min(distance - start, 24 * (0.78 + 0.22 * sin(i * 9)));
            side = 0.5 + 0.36 * sin(i * 13.97) + 0.04 * sin(time * 3 + i);
            fade = sin(phase * PI);
        } else {
            // Stagger the flashes in seconds, independent of the length of the river.
            const seed = i * 0.618 + start * 0.037;
            const clock = seed + time / (1.25 + 0.16 * sin(seed * 19));
            const cycle = Math.floor(clock);
            const phase = (clock - cycle) / 0.63;
            if (phase >= 1) continue;
            const spot = seed * 31 + cycle * 4.7;
            const drift = Math.min(9, speed * 0.14, span * 0.16);
            const size = Math.min(12 + 3 * sin(spot), span * 0.42);
            const offset = (i + 0.5 + 0.45 * sin(spot * 2.3)) / count;
            distance = start + size + offset * (span - size - drift) + phase * drift;
            side = 0.5 + 0.36 * sin(spot * 1.7);
            fade = sin(phase * PI);
            length = size * (0.55 + 0.45 * fade);
        }
        const [lo, hi] = section(channel, distance);
        const [a, b] = section(channel, distance - length);
        const head = lo + (hi - lo) * side,
            tail = a + (b - a) * side;
        const mid = distance - length * 0.48,
            center = (head + tail) / 2;
        const r = (fall ? 2.6 : 2.1) * fade;
        if (vertical)
            g.moveTo(head, distance)
                .lineTo(center - r, mid)
                .lineTo(tail, distance - length)
                .lineTo(center + r, mid)
                .closePath();
        else
            g.moveTo(distance, head)
                .lineTo(mid, center - r)
                .lineTo(distance - length, tail)
                .lineTo(mid, center + r)
                .closePath();
        // Squaring the sine eases opacity in and out with zero slope at both ends.
        if (!fall) g.fill({ color: 0xdff9ff, alpha: 0.46 * fade * fade });
    }
    if (fall) g.fill({ color: 0xf1ffff, alpha: 0.9 });
}

/** Three streams of foam curl inward along the surface, foreshortened by the camera. */
function whirlpool(g: Graphics, [x, y, radius]: WaterScene['pools'][number], time: number, shade: FillGradient) {
    const depth = 0.53;
    g.ellipse(x, y, radius, radius * depth).fill(shade);

    for (let i = 0; i < 9; i++) {
        const stream = i % 3;
        const phase = (time / 3.8 + Math.floor(i / 3) / 3 + stream * 0.135) % 1;
        const fade = sin(PI * phase);
        const length = stream === 0 ? 0.3 : 0.19;
        const width = (stream === 0 ? 0.054 : 0.033) * fade;
        const offset = stream * ((2 * PI) / 3) + time * 0.46;
        // Trace the two sides of a tapered ribbon. Its angular speed increases
        // towards the centre; it fades there before restarting at the edge.
        for (let k = 0; k <= 32; k++) {
            const u = k <= 16 ? k / 16 : (32 - k) / 16;
            const t = phase + (u - 0.5) * length;
            const angle = offset + t * (4.4 + 3.4 * t);
            const edge = (k <= 16 ? 1 : -1) * width * sin(PI * u) * (1 + 0.3 * sin(19 * u + i));
            const r = radius * (0.9 - t * 0.78 + 0.024 * sin(4 * angle + time) + edge);
            const px = x + r * cos(angle),
                py = y + depth * r * sin(angle);
            if (k === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
        g.closePath().fill({ color: stream === 0 ? 0xedffff : 0x95ecff, alpha: 0.81 * fade });
        // Small flecks follow the same spiral, always on the surface.
        const heading = offset + phase * (4.4 + 3.4 * phase);
        for (let j = 0; j < 3; j++) {
            const angle = heading - 0.17 * j;
            const r = radius * (0.9 - phase * 0.78 + 0.085 * sin(i * 7 + j * 2));
            g.circle(x + r * cos(angle), y + depth * r * sin(angle), (1.45 - j * 0.3) * fade);
        }
        g.fill({ color: 0xe7ffff, alpha: 0.75 * fade });
    }
}

function spray(g: Graphics, [x, y, radius]: WaterScene['pools'][number], time: number) {
    // Foam spreads across the surface while individual drops arc back into the pool.
    for (let i = 0; i < 3; i++) {
        const t = (time * 0.92 + i / 3) % 1;
        g.ellipse(x, y + t * 5, radius * (0.32 + t * 0.68), radius * (0.12 + t * 0.26)).stroke({ width: 2.8, color: 0xe6ffff, alpha: 0.84 * (1 - t) });
    }
    const drops = 50;
    const dropScale = Math.min(1, radius / 30) * 0.6;
    for (let i = 0; i < drops; i++) {
        const t = (time * (1.4 + 0.34 * sin(i)) + i * 0.618) % 1;
        const height = radius * (0.11 + 0.29 * ((i * 0.371) % 1));
        g.circle(x + radius * (0.35 + 0.55 * t) * sin(i * 4.9), y + cos(i) * 5 - height * 4 * t * (1 - t), (1.3 + 2.7 * (1 - t)) * dropScale);
    }
    g.fill({ color: 0xf4ffff, alpha: 0.88 });
}

export class DefenseWater extends Container {
    // Blend the painted whitewater into a deeper centre without a hard edge.
    private readonly eddyShade = new FillGradient({
        type: 'radial',
        textureSpace: 'local',
        center: { x: 0.5, y: 0.5 },
        outerCenter: { x: 0.5, y: 0.5 },
        innerRadius: 0,
        outerRadius: 0.5,
        colorStops: [
            { offset: 0, color: 'rgba(5, 58, 95, 0.98)' },
            { offset: 0.38, color: 'rgba(5, 104, 141, 0.91)' },
            { offset: 0.72, color: 'rgba(12, 144, 170, 0.54)' },
            { offset: 1, color: 'rgba(10, 143, 180, 0)' },
        ],
    });
    private readonly foam = new Graphics();
    private water?: ReturnType<typeof surface>;
    private scene?: WaterScene;
    private board?: Texture;
    private time = 0;
    private nextFoam = 0;
    constructor() {
        super();
        this.eventMode = 'none';
        this.addChild(this.foam);
    }
    private clearSurface() {
        if (!this.water) return;
        const geometry = this.water.mesh.geometry;
        this.water.mesh.destroy();
        geometry.destroy();
        this.water = undefined;
        this.foam.clear();
    }
    fit(texture: Texture | null, scene: WaterScene | undefined, width: number, height: number) {
        this.visible = !!(texture && scene);
        if (!texture || !scene) return;
        this.scale.set(width / scene.width, height / scene.height);
        if (this.scene === scene && this.board === texture) return;
        this.clearSurface();
        this.scene = scene;
        this.board = texture;
        // Canvas has no mesh pipe. Animate the highlights and foam over the painted river there.
        if (isWebGLSupported()) {
            this.water = surface(scene, texture);
            this.addChildAt(this.water.mesh, 0);
        }
        this.advance(0);
    }
    advance(seconds: number) {
        if (!this.visible || !this.scene) return;
        this.time += seconds;
        this.water?.ripple(this.time);
        // Keep the surface smooth at the display rate, but limit retessellation of the foam on mobile.
        if (seconds && this.time < this.nextFoam) return;
        this.nextFoam = this.time + 1 / 30 - 0.001;
        this.foam.clear();
        for (const channel of this.scene.channels) glints(this.foam, channel, this.time);
        for (const pool of this.scene.pools) {
            if (pool[3] === 'eddy') whirlpool(this.foam, pool, this.time, this.eddyShade);
            else spray(this.foam, pool, this.time);
        }
    }
    override destroy() {
        this.clearSurface();
        super.destroy({ children: true });
        this.eddyShade.destroy();
    }
}
