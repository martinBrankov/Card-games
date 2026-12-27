import { Container, FillGradient, Graphics, Sprite, type Texture } from 'pixi.js';
import { KELP, REEF_FISH } from './RabbitRegions';
import type { RabbitRun } from './RabbitView';

type ReefArt = typeof REEF_FISH[number] | typeof KELP[number];
// Rock outcrops on the walls of the shaft and along the floor of the passage.
const roots = [
    [-268, 203, 121], [264, 198, 102], [-233, 616, 146], [246, 982, 137],
    [-248, 1252, 113], [-103, 1952, 146], [228, 1952, 94], [528, 1952, 117], [840, 1952, 135],
] as const;

/** Shared between lakes. Keep the seabed behind both the fish and the pickups. */
export class RabbitReef extends Container {
    private readonly beam = new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
        colorStops: [
            { offset: 0, color: '#bffff600' }, { offset: .24, color: '#bffff6ff' },
            { offset: 1, color: '#bffff600' },
        ],
    });
    private readonly rays = this.addChild(new Graphics());
    private readonly plants = roots.map(() => this.addChild(new Sprite()));
    private readonly fish: Sprite[] = [];

    constructor(private readonly art: (key: ReefArt) => Texture) {
        super();
        this.plants.forEach(plant => plant.anchor.set(.5, .95));
    }

    override destroy() {
        if (this.destroyed) return;
        super.destroy({ children: true });
        this.beam.destroy();
    }

    draw(s: RabbitRun, center: number, depth: number) {
        const lake = s.zones.find(z => z.kind === 'lake' && Math.abs(z.x - s.x) < 1500);
        this.visible = !!lake && s.h <= 440;
        if (!lake || !this.visible) return;
        this.x = lake.x;
        const g = this.rays.clear(), t = s.time;
        const visible = (y: number) => y + s.h < 620 && y + s.h > -650;
        const beam = this.beam;
        function light(x: number, y: number, length: number, spread: number) {
            for (let i = 0; i < 6; i++) {
                const a = x + (i - 2.5) * spread + 10 * Math.sin(t * .58 + i);
                const b = a + Math.sin(t * .42 + i * .35) * spread - length * .18;
                const w = spread * (.28 + .11 * Math.sin(t + i));
                for (let j = 0; j < 3; j++) {
                    const f = 1 - .22 * j, u = y + length * f, v = a + (b - a) * f;
                    g.poly([a-w,y,a+w,y,v+2*w,u,v-2*w,u]).fill({fill:beam,alpha:.018+.015*(1+Math.sin(t+i*3))});
                }
            }
        }

        // The plants sway about their roots, never translating away from the rocks.
        const palette = [[0, 3], [3, 0], [1, 0], [0, 2, 1, 3], [2, 1]][s.level - 1];
        this.plants.forEach((plant, i) => {
            const [x, y, height] = roots[i];
            // The first cave already has its own painted kelp bed.
            plant.visible = visible(y) && (s.level !== 1 || i < 5);
            if (!plant.visible) return;
            plant.texture = this.art(KELP[palette[i % palette.length]]);
            plant.position.set(x, y);
            plant.setSize(height * 1.08, height);
            plant.tint = [0x69c5bc, 0xa2ca98, 0x84b7f4, 0x89e2db, 0xb09ada][s.level - 1];
            plant.alpha = i < 5 ? .68 : .74;
            plant.skew.x = .085 * Math.sin(t * 1.6 + i) + .038 * Math.sin(t * .81 - i);
        });

        let used = 0;
        const shoal = (x: number, y: number, reach: number, group: number) => {
            for (let i = 0; i < 4; i++) {
                let fish = this.fish[used++];
                if (!fish) {
                    fish = this.addChild(new Sprite());
                    fish.anchor.set(.5);
                    this.fish.push(fish);
                }
                const seed = i + group * 7 + s.level * 3;
                const phase = t * (.38 + seed % 4 * .048) + group * 2.4 + i * .88;
                const dir = Math.tanh(6 * Math.cos(phase));
                const width = 32 + seed * 7 % 23;
                fish.visible = true;
                fish.texture = this.art(REEF_FISH[seed % REEF_FISH.length]);
                fish.position.set(x + reach * Math.sin(phase), y + (i - 1.5) * 24 + 12 * Math.sin(t * 1.2 + seed));
                const size = width / fish.texture.width;
                fish.scale.set(size * dir * (1 + .055 * Math.sin(9 * t + seed)), size);
                fish.rotation = dir * .13 * Math.cos(t * 1.2 + seed);
                fish.alpha = .78 + .06 * (seed % 4);
                fish.tint = 0xd4faff;
            }
        };
        // Light and fish move more slowly than the walls.
        const dive = s.room === 4 ? Math.max(0, Math.min(1, depth / 300)) : 0;
        const dx = (x: number) => dive * Math.max(-350, Math.min(350, center - lake.x - x));
        const dy = (y: number) => dive * Math.max(-400, Math.min(400, depth - y));
        for (const [y,span] of [[25,62],[384,43],[790,39],[1170,18],[1486,40]]) {
            if (!visible(y + 140 + .38 * dy(y))) continue;
            const x = y === 1486 ? 770 : 0;
            light(x + .38 * dx(x), y === 25 || y === 1486 ? y : y + .38 * dy(y), y===25?168:280,span);
            shoal(x + .18 * dx(x), y + 93 + .18 * dy(y + 93), span*2.35, Math.floor(y / 300));
        }
        if (visible(1773)) shoal(390 + .18 * dx(390), 1796 + .18 * dy(1796), 300, 6);
        for (; used < this.fish.length; used++) this.fish[used].visible = false;
    }
}
