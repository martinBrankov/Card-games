import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { RabbitOak } from './RabbitOak';
import type { RabbitRun } from './RabbitView';

const gold = 0xffda83;
function caption(size: number, colour = gold, bold = true) {
    const t = new Text({ style: { fontFamily: 'Arial', fontSize: size, fontWeight: bold ? 'bold' : 'normal', fill: colour, align: 'center', lineHeight: size * 1.28 } });
    t.anchor.set(0.5);
    return t;
}

/** One playable clearing. The number and the button both start or resume it. */
export class RabbitMap extends Container {
    private readonly art = this.addChild(new Sprite());
    private readonly oak: RabbitOak;
    private time = 0;
    private centre = 0;
    private pan = 0;
    private readonly trail = this.addChild(new Graphics());
    private readonly locked = [2, 3, 4, 5].map(level => {
        const marker = this.addChild(new Container());
        const g = marker.addChild(new Graphics());
        g.circle(0, 3, 23).fill({ color: 0x0d1020, alpha: 0.48 });
        g.circle(0, 0, 22).fill(0x282639).stroke({ color: 0xdcc38c, width: 2 });
        g.circle(0, 0, 18).stroke({ color: 0x6e6270, width: 1 });
        const label = marker.addChild(caption(21, 0xe7dfd2));
        label.text = String(level);
        label.y = -2;
        const lock = marker.addChild(new Graphics());
        lock.roundRect(7, 6, 11, 14, 5.5).stroke({ color: 0x251920, width: 6 });
        lock.roundRect(7, 6, 11, 14, 5.5).stroke({ color: gold, width: 3 });
        lock.roundRect(2, 12, 21, 16, 4).fill(gold).stroke({ color: 0x251920, width: 2 });
        lock.circle(12.5, 19, 2.5).fill(0x452a17).rect(11.25, 19, 2.5, 5).fill(0x452a17);
        return marker;
    });
    private readonly panel = this.addChild(new Container());
    private readonly pin = this.addChild(new Container());
    private readonly objects: Sprite[];
    private readonly story = this.panel.addChild(caption(16, 0xfff4db, false));
    private readonly play = this.panel.addChild(caption(19, 0x36200b));
    private readonly number = this.pin.addChild(caption(26, 0xfff4d0));
    private readonly button = new Graphics();

    constructor(map: Texture, foliage: Texture, relics: Texture[]) {
        super();
        this.art.texture = map;
        this.oak = this.addChildAt(new RabbitOak(foliage, relics), 1);
        this.art.anchor.set(0.5, 0.44);
        this.visible = false;
        const g = this.panel.addChildAt(new Graphics(), 0);
        g.roundRect(-174, -222, 348, 222, 24).fill({ color: 0x0b201f, alpha: 0.96 }).stroke({ color: gold, width: 2 });
        const title = this.panel.addChild(caption(23));
        title.text = 'Слънчевата гора';
        title.y = -193;
        this.story.y = -149;
        this.objects = relics.map((texture, i) => {
            const x = (i - 2) * 55;
            g.circle(x, -94, 21).fill(0x041313).stroke({ color: 0x936d36, width: 1.3 });
            const icon = this.panel.addChild(new Sprite(texture));
            icon.anchor.set(0.5);
            icon.position.set(x, -94);
            icon.setSize(33, 33);
            return icon;
        });
        this.panel.addChildAt(this.button, 1);
        this.button.roundRect(-135, -60, 270, 46, 23).fill(0xffbf44).stroke({ color: 0xffedb2, width: 2 });
        this.play.y = -37;
        const badge = this.pin.addChildAt(new Graphics(), 0);
        badge.poly([-11, 20, 0, 37, 11, 20]).fill(gold);
        badge.circle(0, 0, 27).fill(0x133531).stroke({color: gold, width: 3});
        badge.circle(0, 0, 22).stroke({ color: 0x97783a, width: 1 });
    }

    revive(seconds: number) {
        this.time = seconds;
        const shift = this.pan * Math.sin(Math.PI * Math.min(1, seconds / 5.2)) ** 2;
        this.art.x = this.centre + shift;
        this.oak.x = this.art.x - 512 * this.art.scale.x;
        this.oak.draw(seconds);
    }

    accepts(x: number, y: number) {
        const s = this.panel.scale.x;
        return Math.hypot(x - this.pin.x, y - this.pin.y) < 54 * s ||
            (Math.abs(x - this.panel.x) <= 144 * s && Math.abs(y - this.panel.y + 37 * s) < 30 * s);
    }

    layout(run: RabbitRun, width: number, height: number, inset: number) {
        const scale = Math.min(1.35, (width - 20) / 348, height / 460);
        const ratio = Math.max(width / this.art.texture.width, (height + inset) / this.art.texture.height);
        this.centre = width / 2;
        this.pan = Math.max(0, Math.min(112 * ratio, 512 * ratio - this.centre));
        this.art.scale.set(ratio);
        this.art.position.set(width / 2, (height + inset) * 0.44 - inset);
        this.oak.position.set(width/2 - 512*ratio, this.art.y - 1536*.44*ratio);
        this.oak.scale.set(ratio);
        const celebrating = run.phase === 'won';
        this.oak.visible = celebrating || run.savedForest;
        if (celebrating) this.revive(this.time);
        else if (this.oak.visible) this.oak.draw(6);
        this.panel.visible = this.pin.visible = this.trail.visible = !celebrating;
        this.locked.forEach(marker => marker.visible = !celebrating);
        if (celebrating) return;
        this.time = 0;
        this.pin.position.set(width / 2, this.art.y - 36 * scale);
        this.pin.scale.set(scale);
        const span = Math.min(width * 0.34, 236 * scale);
        const rise = Math.max(0, this.pin.y - Math.max(35 * scale, 115 * ratio - inset));
        this.trail.clear();
        let from = this.pin;
        this.locked.forEach((marker, i) => {
            const outer = i === 0 || i === 3;
            const dx = (i < 2 ? -1 : 1) * span * (outer ? 1 : 0.48);
            const dy = -rise * (outer ? 0.68 : 0.96);
            marker.position.set(this.pin.x + dx, this.pin.y + dy);
            marker.scale.set(scale);
            const steps = Math.round(Math.hypot(marker.x - from.x, marker.y - from.y) / (13 * scale));
            for (let j = 1; j < steps; j++) {
                const f = j / steps;
                const x = from.x + f * (marker.x - from.x);
                const y = from.y + f * (marker.y - from.y) + Math.sin(f * Math.PI) * (i ? -9 : 12) * scale;
                this.trail.circle(x, y, 3.2 * scale).fill(0xffdf96).stroke({ color: 0x573722, width: scale });
            }
            from = marker;
        });
        this.panel.scale.set(scale);
        this.panel.position.set(width / 2, height - 19 * scale);
        const done = run.savedForest && !run.checkpoint;
        this.number.text = done ? '✓' : '1';
        this.story.text = done ? 'Първият клон на Златния дъб оживя!\nПетте реликви върнаха светлината.'
            : 'Златният дъб е изсъхнал. Събери петте\nреликви и съживи първия му клон.';
        this.play.text = run.checkpoint ? 'Продължи' : done ? 'Играй отново' : 'Започни';
        this.objects.forEach((icon, i) => icon.alpha = done || run.relics.includes(i) ? 1 : 0.44);
    }
}
