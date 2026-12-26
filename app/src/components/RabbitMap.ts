import { Container, FillGradient, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { RabbitOak } from './RabbitOak';
import type { RabbitRun } from './RabbitView';

const gold = 0xffda83;
function caption(size: number, colour = gold, bold = true) {
    const t = new Text({ style: { fontFamily: 'Arial', fontSize: size, fontWeight: bold ? 'bold' : 'normal', fill: colour, align: 'center', lineHeight: size * 1.28 } });
    t.anchor.set(0.5);
    return t;
}

function completionMark(parent: Container, offset: number) {
    const mark = parent.addChild(new Graphics());
    mark.circle(0, 0, 10).fill(0x11533e).stroke({color: gold, width: 1.6});
    mark.moveTo(-5, 0).lineTo(-1, 4).lineTo(6, -4).stroke({color: 0xfff6bd, width: 2.5});
    mark.position.set(offset, offset);
    return mark;
}

/** Select a branch, then tap it again or press the button to play. */
export class RabbitMap extends Container {
    private readonly art = this.addChild(new Sprite());
    private readonly headerShade = this.addChild(new Graphics());
    private readonly branches: RabbitOak[];
    private stage = 1;
    private readonly title = caption(21);
    private readonly preview = new Sprite();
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
        return Object.assign(marker, { lock, badge:g, check:completionMark(marker, 15) });
    });
    private readonly panel = this.addChild(new Container());
    private readonly pin = this.addChild(new Container());
    private readonly objects: Sprite[];
    private readonly story = this.panel.addChild(caption(16, 0xfff4db, false));
    private readonly play = this.panel.addChild(caption(19, 0x36200b));
    private readonly firstCheck = completionMark(this.pin, 22);
    private readonly number = this.pin.addChild(caption(26, 0xfff4d0));
    private readonly button = new Graphics();

    constructor(map: Texture, foliage: Texture, relics: Texture[], private readonly names: string[], private readonly landscapes: Texture[]) {
        super();
        this.art.texture = map;
        const shade = new FillGradient({
            type: 'linear', textureSpace: 'local', start: { x: 0, y: 0 }, end: { x: 0, y: 1 },
            colorStops: [{ offset: 0, color: '#061628cc' }, { offset: .55, color: '#06162888' }, { offset: 1, color: '#06162800' }],
        });
        this.headerShade.rect(0, 0, 1, 1).fill(shade);
        this.headerShade.once('destroyed', () => shade.destroy());
        this.branches = [1,2,3,4,5].map(level => this.addChildAt(new RabbitOak(foliage, relics, level),level));
        this.art.anchor.set(0.5, 0.44);
        this.visible = false;
        const g = this.panel.addChildAt(new Graphics(), 0);
        g.roundRect(-174, -222, 348, 222, 24).fill({ color: 0x0b201f, alpha: 0.96 }).stroke({ color: gold, width: 2 });
        // Preview the selected region under the heading while keeping the oak and route visible.
        this.panel.addChildAt(this.preview, 1);
        this.preview.anchor.set(.5);
        this.preview.position.set(0, -160);
        const previewMask = this.panel.addChild(new Graphics());
        previewMask.roundRect(-172, -220, 344, 98, 21).fill(0xffffff);
        this.preview.mask = previewMask;
        this.preview.alpha = .32;
        const title = this.panel.addChild(this.title);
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
        const shift = (this.stage < 3 ? 1 : this.stage > 3 ? -1 : 0) * this.pan * Math.sin(Math.PI * Math.min(1, seconds / 5.2)) ** 2;
        this.art.x = this.centre + shift;
        this.branches.forEach(branch => branch.x = this.art.x - 512 * this.art.scale.x);
        this.branches[this.stage-1].draw(seconds);
    }

    target(x: number, y: number) {
        const s = this.panel.scale.x;
        if (Math.hypot(x-this.pin.x,y-this.pin.y) < 43*s) return 1;
        const i = this.locked.findIndex(pin => Math.hypot(x-pin.x,y-pin.y) < 30*s);
        return i<0 ? 0 : i+2;
    }

    accepts(x: number, y: number) {
        const s = this.panel.scale.x;
        return (Math.abs(x - this.panel.x) <= 144 * s && Math.abs(y - this.panel.y + 37 * s) < 30 * s);
    }

    layout(run: RabbitRun, width: number, height: number, inset: number) {
        const scale = Math.min(1.35, (width - 20) / 348, height / 460);
        const ratio = Math.max(width / this.art.texture.width, (height + inset) / this.art.texture.height);
        this.headerShade.y = -inset;
        this.headerShade.scale.set(width, inset * 1.45);
        this.centre = width / 2;
        this.pan = Math.max(0, Math.min(112 * ratio, 512 * ratio - this.centre));
        this.art.scale.set(ratio);
        this.art.position.set(width / 2, (height + inset) * 0.44 - inset);
        this.stage = run.level;
        this.preview.visible = run.level > 1;
        if (this.preview.visible) {
            this.preview.texture = this.landscapes[run.level - 2];
            this.preview.setSize(344, 344);
        }
        this.title.tint = [0xffffff, 0xffe6be, 0xacfaff, 0xffdbcd, 0xedbfff][run.level - 1];
        const celebrating = run.phase === 'won';
        this.branches.forEach((branch,i) => {
            branch.position.set(width/2 - 512*ratio, this.art.y - 1536*.44*ratio);
            branch.scale.set(ratio);
            const active = celebrating && i+1===run.level;
            branch.visible = active || i<run.completed;
            if (branch.visible && !active) branch.draw(6);
        });
        if (celebrating) this.revive(this.time);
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
            const level = i+2;
            marker.lock.visible = !run.testing && level > run.completed + 1;
            marker.check.visible = level <= run.completed;
            marker.badge.tint = marker.lock.visible ? 0xaaaacc : 0xffffff;
            marker.scale.set(scale*(level===run.level ? 1.17 : 1));
            if (level===run.level) this.trail.circle(marker.x,marker.y,31*scale).fill(0xffcb55);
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
        const resume = !!run.checkpoint || run.time > 0;
        const done = run.level <= run.completed && !resume;
        this.firstCheck.visible = run.completed > 0;
        this.number.text = '1';
        this.title.text = this.names[run.level-1] ?? 'Слънчевата гора';
        this.story.text = run.testing ? 'Тест • Безсмъртен заек\nВсички нива са отворени' : run.completed === 5 && done ? 'Златният дъб отново е жив!\nИзбери ниво за ново приключение.'
            : 'Ниво ' + run.level + '   •   Съживени клони ' + run.completed + ' / 5\n' +
                ['Събери петте реликви на гората.', 'Премини по кехлибарените скали.', 'Прекоси ледника сред снежинките.', 'Открий тайните на кораловите острови.', 'Разсей бурята над крепостта.'][run.level-1];
        this.play.text = resume ? 'Продължи' : done ? 'Играй отново' : 'Започни';
        this.objects.forEach((icon, i) => icon.alpha = done || run.relics.includes(i) ? 1 : 0.44);
    }
}
