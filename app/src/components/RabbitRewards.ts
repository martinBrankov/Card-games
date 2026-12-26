import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';

interface Flight {
    icon: Sprite;
    target: Sprite;
    start: number;
    duration: number;
    x: number;
    y: number;
    width: number;
    colour: number;
}

const unit = (value: number) => Math.min(1, Math.max(0, value));

/** Screen-space pickups, independent of the scrolling camera. The game clock stops on pause. */
export class RabbitRewards extends Container {
    private readonly trails = this.addChild(new Graphics());
    private readonly icons = this.addChild(new Container());
    private readonly glow = new FillGradient({
        type: 'radial', textureSpace: 'local',
        center: { x: 0.5, y: 0.5 }, outerCenter: { x: 0.5, y: 0.5 },
        innerRadius: 0, outerRadius: 0.5,
        colorStops: [
            { offset: 0, color: '#ffffff' },
            { offset: 0.38, color: '#fffde6' },
            { offset: 0.68, color: 'rgba(255,215,104,0.64)' },
            { offset: 1, color: 'rgba(255,184,76,0)' },
        ],
    });
    private readonly light = this.addChild(new Graphics().circle(0, 0, 128).fill(this.glow));
    private readonly veil = this.addChild(new Graphics());
    private readonly flights: Flight[] = [];

    launch(source: Sprite, target: Sprite, time: number, colour: number, special: boolean, zoom: number) {
        const icon = this.icons.addChild(new Sprite(source.texture));
        icon.anchor.set(0.5);
        const { x, y } = this.toLocal({ x: 0, y: -source.texture.height / 2 }, source);
        const width = source.width * zoom;
        this.flights.push({ icon, target, start: time, duration: special ? 0.56 : 0.4, x, y, width, colour });
    }

    pending(target: Sprite) {
        let count = 0;
        for (const flight of this.flights) if (flight.target === target && flight.icon.visible) count++;
        return count;
    }

    reset() {
        for (const flight of this.flights) flight.icon.destroy();
        this.flights.length = 0;
    }

    updateFlights(time: number) {
        const g = this.trails.clear();
        for (let i = this.flights.length - 1; i >= 0; i--) {
            const f = this.flights[i];
            const { icon, target, colour } = f;
            const elapsed = time - f.start;
            const t = unit(elapsed / f.duration);
            const endY = target.y - target.height * target.anchor.y;
            icon.visible = t < 1;
            if (!icon.visible) {
                const pulse = unit((elapsed - f.duration) / 0.2);
                if (pulse >= 1) {
                    icon.destroy();
                    this.flights.splice(i, 1);
                } else {
                    g.circle(target.x, endY, 10 + pulse * 17).stroke({ width: 3, color: colour, alpha: 1 - pulse });
                    g.circle(target.x, endY, 14).fill({ color: 0xfff8b5, alpha: (1 - pulse) * 0.45 });
                }
                continue;
            }
            const bend = target.x > f.x ? -45 : 45;
            for (let j = 6; j >= 0; j--) {
                const u = unit(t - j * 0.027);
                const x = f.x + (target.x - f.x) * u + Math.sin(u * Math.PI) * bend;
                const y = f.y + (endY - f.y) * (1 - (1 - u) ** 2);
                if (j) g.circle(x, y, 6 - j * 0.8).fill({ color: j % 2 ? colour : 0xffffff, alpha: 0.85 - j * 0.12 });
                else icon.position.set(x, y);
            }
            icon.rotation = Math.sin(t * Math.PI * 2) * 0.28;
            icon.scale.set((f.width * (1 - t) + target.width * t + 9 * Math.sin(t * Math.PI)) / icon.texture.width);
        }
    }

    flash(progress: number, x: number, y: number, w: number, h: number, inset: number) {
        this.veil.clear();
        const strength = unit(1 - Math.abs(2 * progress - 1));
        this.light.visible = strength > 0;
        if (!strength) return null;
        this.light.position.set(x, y);
        this.light.alpha = unit(strength * 3);
        this.light.scale.set((35 + Math.hypot(w, h + inset) * strength ** 2) / 128);
        // Keep the room swap fully covered even on a slow frame.
        const fade = unit((strength - 0.25) / 0.53);
        const shade = { color: 0xfffef3, alpha: fade * fade * (3 - 2 * fade) };
        this.veil.rect(0, -inset, w, h + inset).fill(shade);
        return shade;
    }

    override destroy() {
        this.reset();
        super.destroy({ children: true });
        this.glow.destroy();
    }
}
