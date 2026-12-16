import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';

export type RoadSection = [number, number, number, number];

/** Ground detail in painting coordinates. The same seed keeps each bend stable on resize. */
export class DefenseRoad extends Container {
    private track?: RoadSection[];
    private sheet?: Texture;
    private frames: Texture[] = [];
    private grass: Sprite[] = [];
    private wind = 0;

    constructor() {
        super();
        this.eventMode = 'none';
    }

    fit(board: Texture | null, sheet: Texture | null, track: RoadSection[] | undefined, width: number, height: number) {
        this.visible = !!(sheet && board && track);
        if (!board || !sheet || !track) return;
        this.scale.set(width / board.width, height / board.height);
        if (track === this.track && sheet === this.sheet) return;
        this.clearRoad();
        this.track = track;
        this.sheet = sheet;
        sheet.source.autoGenerateMipmaps = true;
        const cell = sheet.width / 4;
        for (let i = 0; i < 16; i++) {
            const frame = new Rectangle(sheet.frame.x + (i % 4) * cell, sheet.frame.y + Math.floor(i / 4) * cell, cell, cell);
            this.frames.push(new Texture({ source: sheet.source, frame }));
        }
        let state = 9453;
        const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
        const soil = this.addChild(new Graphics());
        const stones = this.addChild(new Container());
        const plants = this.addChild(new Container());
        const place = (frame: number, x: number, y: number, w: number, h: number, plant = false) => {
            const sprite = (plant ? plants : stones).addChild(new Sprite(this.frames[frame]));
            sprite.anchor.set(0.5, plant ? (frame < 4 ? 0.875 : 0.765) : 0.53);
            sprite.position.set(x, y);
            sprite.scale.set((random() < 0.5 ? -w : w) / cell, h / cell);
            return sprite;
        };
        for (let i = 1; i < track.length; i++) {
            const a = track[i - 1],
                b = track[i];
            const at = (t: number, u: number) => {
                const x = a[0] + t * (b[0] - a[0]),
                    y = a[1] + t * (b[1] - a[1]);
                return { x: x + u * (a[2] + t * (b[2] - a[2]) - x), y: y + u * (a[3] + t * (b[3] - a[3]) - y) };
            };
            // Broken wheel marks and warm, uneven patches of packed earth.
            for (const line of [0.31, 0.69]) {
                for (let j = 0; j < 4; j++) {
                    const u = line + (random() - 0.5) * 0.065;
                    const start = at(random() * 0.32, u),
                        end = at(0.6 + random() * 0.4, u + (random() - 0.5) * 0.03);
                    soil.moveTo(start.x, start.y)
                        .lineTo(end.x, end.y)
                        .stroke({ color: j === 0 ? 0xffefb5 : 0x9a4c24, width: 1 + random() * 4, alpha: 0.04 + random() * 0.05, cap: 'round' });
                }
            }
            for (let j = 0; j < 25; j++) {
                const p = at(random(), random());
                const size = j < 6 ? 4 + random() * 10 : 0.6 + random() * 3;
                soil.ellipse(p.x, p.y, size, size * (0.25 + random() * 0.4)).fill({
                    color: random() < 0.5 ? 0xffe6a1 : 0x9e4c1d,
                    alpha: (j < 6 ? 0.08 : 0.21) * random(),
                });
            }
            for (const side of [0, 1]) {
                const sign = side === 0 ? 1 : -1;
                // Keep the middle open. Put weathered stones and chips mostly on the shoulders.
                const p = at(random(), side + sign * (0.06 + random() ** 2 * 0.39));
                const w = 18 + random() * 22;
                place(12 + Math.floor(random() * 4), p.x, p.y, w, w * 0.68).alpha = 0.52 + random() * 0.38;
                if (random() < 0.46) {
                    const q = at(random(), side + sign * (random() * 0.19 - 0.09));
                    const size = 9 + random() * 14;
                    place(8 + Math.floor(random() * 4), q.x, q.y, size, size * 0.78).alpha = 0.87;
                }
                if (random() < 0.26) continue;
                const cluster = random();
                const count = 1 + Math.floor(random() * 3);
                for (let j = 0; j < count; j++) {
                    const q = at(Math.max(0, Math.min(1, cluster + j * 0.22)), side + sign * (0.06 - random() * 0.16));
                    if (q.x < 6 || q.y > board.height - 3) continue;
                    const frame = (random() < 0.25 ? 4 : 0) + Math.floor(random() * 4);
                    const size = (j === 0 ? 23 + random() * 18 : 13 + random() * 14) * (frame < 4 ? 1 : 1.28);
                    soil.ellipse(q.x + 2, q.y, size * 0.35, size * 0.089).fill({ color: 0x472805, alpha: 0.25 });
                    const tuft = place(frame, q.x, q.y, size, size * (0.65 + 0.35 * random()), true);
                    this.grass.push(tuft);
                }
            }
        }
        plants.children.sort((a, b) => a.y - b.y);
    }

    breeze(seconds: number) {
        if (!this.visible) return;
        this.wind += seconds;
        for (const tuft of this.grass) {
            const phase = this.wind * 2 - tuft.x * 0.016 + tuft.y * 0.008;
            tuft.skew.x = 0.095 * Math.sin(phase) + 0.04 * Math.sin(phase * 2.4 + tuft.y);
        }
    }

    private clearRoad() {
        for (const child of this.removeChildren()) child.destroy({ children: true });
        for (const frame of this.frames) frame.destroy(false);
        this.frames.length = this.grass.length = 0;
    }
    override destroy() {
        this.clearRoad();
        super.destroy();
    }
}
