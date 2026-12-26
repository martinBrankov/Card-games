import { MeshRope, Point, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { RabbitRun } from './RabbitView';

export const RABBIT_KIT = ['bag', 'bomb', 'grenade', 'sling', 'blaster', 'mask', 'tank', 'glider', 'vine', 'ladder', 'tunnel', 'chest', 'coral', 'flag', 'wings', 'bolt', 'lavaDoor', 'groveDoor', 'iceDoor', 'moonDoor', 'sunDoor', 'reefDoor', 'lake', 'bough', 'log', 'sprig', 'cliff', 'gorge', 'grotto', 'shaft', 'deepbank', 'passage', 'vineCrown', 'meadow', 'stones', 'vineStrip', 'map'] as const;
export const PORTALS = RABBIT_KIT.slice(16, 22);
export const WEAPONS = ['bolt', 'sling', 'blaster', 'bomb', 'grenade'] as const;
export type RabbitWeapon = typeof WEAPONS[number];
export type RabbitZone = { x: number; h: number; kind: 'vine' | 'ladder' | 'tunnel' } | { x: number; h: number; radius: number; kind: 'gap' } | { x: number; h: number; radius: number; floor: number; kind: 'lake' };
export type Skill = 'glide' | 'climb' | 'swing' | 'dive';
export interface RabbitGear {
    /** Positive seconds of charge, negative seconds until ready. */
    charge: Record<Skill, number>;
    doorHeights: number[];
    entrance: number;
    zones: RabbitZone[];
    scuba: boolean;
    weapon: RabbitWeapon;
    bagOpen: boolean;
    mapOpen: boolean;
    savedForest: boolean;
    ammo: Record<Exclude<RabbitWeapon, 'bolt'>, number>;
    shots: { kind: RabbitWeapon; x: number; h: number; vx: number; vy: number; life: number; blast: number }[];
    swimming: boolean;
    climbing: boolean;
    gliding: boolean;
    takeoff: number;
    airJump: boolean;
    swing?: { pivot: number; angle: number; speed: number };
    checkpoint?: { x: number; h: number; time: number };
}

type Grip = { x: number; y: number };
type Kit = typeof RABBIT_KIT[number];

export function drawShield(g: Graphics, x: number, y: number, r: number) {
    g.moveTo(x, y - r * 0.54).lineTo(x + r * 0.42, y - r * 0.36)
        .quadraticCurveTo(x + r * 0.42, y + r * 0.3, x, y + r * 0.53)
        .quadraticCurveTo(x - r * 0.42, y + r * 0.3, x - r * 0.42, y - r * 0.36)
        .closePath().fill(0x287ca9).stroke({ color: 0x9fffff, width: 2.5 });
}

/** Draw only nearby equipment. Keep sprites pooled across frames and room changes. */
export class RabbitKit {
    private readonly pool: Sprite[] = [];
    private used = 0;
    private readonly vines = new Map<number, { mesh: MeshRope; points: Point[] }>();
    private readonly effects: Graphics;
    private readonly water: Graphics;
    readonly bag: Sprite;
    private readonly loot: Sprite[];
    private readonly counts: Text[];
    private readonly rows: Text[];
    private readonly button: Graphics;
    private readonly ability: Sprite;
    private readonly timer: Text;
    private readonly rounds: Text;
    private readonly stock: Text[];
    private readonly down: Sprite;
    private readonly action: Sprite;
    private readonly menu: Container;
    private readonly slots: Sprite[];
    private readonly border: Graphics;
    private readonly label: Text;

    constructor(private readonly world: Container, private readonly rigging: Container, ui: Container, private readonly texture: (name: Kit | 'carrot' | 'gem' | 'key' | 'acorn' | 'feather' | 'moon' | 'sun') => Texture) {

        this.effects = world.addChild(new Graphics());
        this.water = world.addChild(new Graphics());
        const icon = (parent: Container, key: Kit) => {
            const s = parent.addChild(new Sprite(texture(key)));
            s.anchor.set(0.5);
            return s;
        };
        this.button = ui.addChild(new Graphics());
        this.bag = icon(ui, 'bag');
        this.ability = icon(ui, 'glider');
        this.down = icon(ui, 'mask');
        const text = (parent: Container, size: number) => {
            const t = parent.addChild(new Text({ style: { fill: 0xffe6a3, fontFamily: 'Arial', fontSize: size, fontWeight: 'bold' } }));
            t.anchor.set(0.5);
            return t;
        };
        this.timer = text(ui, 14);
        this.action = icon(ui, 'bolt');
        this.rounds = text(ui, 14);
        this.menu = ui.addChild(new Container());
        this.border = this.menu.addChild(new Graphics());
        this.loot = (['carrot','gem','mask','key','acorn','feather','moon','sun'] as const).map(k => {
            const sprite = this.menu.addChild(new Sprite(this.texture(k)));
            sprite.anchor.set(0.5);
            return sprite;
        });
        this.counts = [text(this.menu, 17), text(this.menu, 17)];
        this.rows = [text(this.menu, 15), text(this.menu, 15), text(this.menu, 13)];
        this.slots = WEAPONS.map(k => icon(this.menu, k));
        this.stock = WEAPONS.map(() => text(this.menu, 15));
        this.label = this.menu.addChild(new Text({ style: { fill: 0xffe399, fontSize: 16, fontWeight: 'bold' } }));
        this.label.anchor.set(0.5);
    }

    private put(key: Kit, x: number, y: number, w: number, h = w, facing = 1) {
        const s = this.pool[this.used] ?? (this.pool[this.used] = this.world.addChild(new Sprite()));
        this.used++;
        s.visible = true;
        s.texture = this.texture(key);
        s.position.set(x, y);
        s.anchor.set(0.5);
        s.setSize(w, h);
        s.scale.x = Math.abs(s.scale.x) * facing;
        s.rotation = 0;
        s.alpha = 1;
        return s;
    }

    /** A single flexible stem. Its free end lags on release, leaves follow each local tangent. */
    private readonly stems = new Map<number, { time: number; x: number; y: number; bend: number }>();

    private vine(s: RabbitRun, z: RabbitZone, grip?: Grip) {

        const held = s.swing?.pivot === z.x;
        const phase = s.time * 2.4 + z.x;
        const dx = held ? s.x - z.x + (grip?.x ?? 0) : Math.sin(phase) * 29;
        const dy = held ? z.h - s.h - (grip?.y ?? 101) - 6 : 231 + Math.cos(phase * 2) * 4;
        const bend = held ? -s.swing!.speed * 9 : 19 * Math.sin(phase - 1);
        let state = this.stems.get(z.x);
        if (!state || s.time < state.time || s.time - state.time > 0.3) {
            state = { time: s.time, x: dx, y: dy, bend };
            this.stems.set(z.x, state);
        }
        const dt = s.time - state.time;
        const follow = held ? 1 : 1 - Math.exp(-dt * 6);
        state.x += (dx - state.x) * follow;
        state.y += (dy - state.y) * follow;
        state.bend += (bend - state.bend) * (1 - Math.exp(-dt * 8));
        state.time = s.time;
        let rope = this.vines.get(z.x);
        if (!rope) {
            const points = Array.from({ length: 25 }, () => new Point());
            const mesh = this.rigging.addChild(new MeshRope({ texture: this.texture('vineStrip'), width: 107, points }));
            rope = { mesh, points };
            this.vines.set(z.x, rope);
        }
        rope.mesh.visible = true;
        rope.points.forEach((point, i) => {
            const t = i / 24;
            const bow = Math.sin(t * Math.PI) * (state.bend + 4 * Math.sin(phase + t * 7));
            point.set(z.x + state.x * t + bow, -z.h - 18 + (state.y + 39) * t);
        });
    }

    draw(s: RabbitRun, left: number, width: number, grip?: Grip) {
        this.used = 0;
        for (const vine of this.vines.values()) vine.mesh.visible = false;
        const g = this.effects.clear(), water = this.water.clear();
        for (const z of s.zones) {
            if (z.x < left - 1450 || z.x > left + width + 1200) continue;
            if (z.kind === 'vine') this.vine(s, z, grip);
            if (z.kind === 'gap') {
                for (const sign of [-1, 1]) {
                    const x = z.x + sign * (z.radius + 78);
                    g.moveTo(x, 2).lineTo(x, -128).stroke({ color: 0x523015, width: 9 });
                    g.moveTo(x - 2, 0).lineTo(x - 2, -128).stroke({ color: 0xe4b468, width: 3 });
                    for (let i = 0; i < 6; i++) {
                        const y = -110 + Math.sin(s.time * 6 - i * 0.8) * i * 1.1;
                        g.moveTo(x - sign * i * 13, y).lineTo(x - sign * (i + 1) * 13, y + 1)
                            .stroke({ width: 32 - i * 3, color: i % 2 ? 0xfff6cd : 0xe04715 });
                    }
                }
                for (let i = 0; i < 16; i++) {
                    const t = (s.time * 0.42 + i * 0.34) % 1;
                    const x = z.x + (i * 197 % 1180) - 590 + 50 * Math.sin(t * 3);
                    const y = 110 - 590 * t;
                    g.moveTo(x, y).quadraticCurveTo(x + 25, y - 25, x + 5, y - 65)
                        .stroke({ width: 3, color: 0xffffff, alpha: 0.54 * Math.sin(t * Math.PI) });
                }
            }
            if (z.kind === 'lake') {
                const y = -z.h;
                // A moving light trail points down the shaft, then toward the dry shelf.
                const inward = s.items.some(item => !item.taken && Math.abs(item.x - z.x - 1130) < 1 && item.h === z.floor + 60);
                if (s.scuba && Math.abs(s.x - z.x) < 1220) {
                    const x = z.x + (inward ? 88 : 710);
                    const bottom = 1750;
                    for (let i = 0; i < 3; i++) {
                        const t = (s.time * 0.85 + i / 3) % 1;
                        const a = 0.88 * Math.sin(Math.PI * t);
                        const py = 142 + t * 70;
                        water.moveTo(z.x - 11, py).lineTo(z.x, py + 9).lineTo(z.x + 11, py)
                            .stroke({ color: 0xbffcff, width: 3, alpha: a });
                        const dir = inward ? 1 : -1;
                        const px = x + dir * 62 * t;
                        water.moveTo(px, bottom - 10).lineTo(px + dir * 9, bottom).lineTo(px, bottom + 10)
                            .stroke({ color: 0xffdf71, width: 4, alpha: a });
                    }
                }
                water.moveTo(z.x - 350, y).lineTo(z.x + 350, y)
                    .quadraticCurveTo(z.x + 335, y + 179, z.x + 210, y + 179)
                    .lineTo(z.x - 210, y + 179).quadraticCurveTo(z.x - 335, y + 179, z.x - 360, y)
                    .fill({ color: 0x1bbac5, alpha: 0.24 });
                for (let i = 0; i < 38; i++) {
                    const x = z.x - 350 + i * 18;
                    const wave = y + 3 * Math.sin(s.time * 3 + i * 0.55);
                    if (Math.sin(i + s.time * 3) > 0) water.moveTo(x, wave).lineTo(x + 19, wave - 1)
                        .stroke({ color: 0xf3ffff, width: 2, alpha: 0.68 });
                }
                for (let i = 0; i < 21; i++) {
                    const t = (s.time * 0.32 + i * 0.31) % 1;
                    water.circle(z.x + (i * 181 % 570) - 285 + Math.sin(t * 12) * 5, y + 155 * (1 - t), 2 + i % 4)
                        .stroke({ color: 0xc5ffff, width: 1.4, alpha: 0.55 * Math.sin(t * Math.PI) });
                }
                const surface = s.h < -225 && s.x > z.x + 660 ? 1486 : y;
                if (s.h < -950) for (let i = 0; i < 17; i++) {
                    const x = z.x + 631 + i * 16;
                    const wave = 1486 + 3 * Math.sin(s.time * 2.7 + i * .8);
                    water.moveTo(x, wave).lineTo(x + 16, wave - 2).stroke({ color: 0xcaffff, width: 3, alpha: .58 });
                }
                if (s.swimming && Math.abs(s.x - z.x) < 940) {
                    const depth = -s.h - surface;

                    if (depth < 77) {
                        for (let i = 0; i < 3; i++) {
                            const t = (s.time * 1.8 + i / 3) % 1;
                            water.ellipse(s.x - s.vx * t * 0.22, surface + t * 6, 19 + t * 55, 3 + t * 7)
                                .stroke({ width: 3, color: 0xe2ffff, alpha: 1 - t });
                        }
                    } else for (let i = 0; i < 5; i++) {
                        const t = (s.time + i / 5) % 1;
                        water.circle(s.x + 30 * s.facing + 7 * Math.sin(8 * t), -s.h - 78 - t * Math.min(154, depth - 78), 2 + 5 * t)
                            .stroke({ width: 2, color: 0xddffff, alpha: 1 - t });
                    }
                }
            }
        }
        const { x, h, facing } = s;
        // Only the drawn fallback needs a sprite. The 3D hero carries its own wing.
        if (s.gliding && !grip) this.put('glider', x, -h - 156, 263, 163, facing);
        if (s.swimming && s.scuba && !grip) {
            this.put('tank', x - facing * 15, -h - 69, 38, 64, facing).rotation = facing * 0.94;
            this.put('mask', x + facing * 33, -h - 78, 54, 45, facing);
        }
        if (!grip && s.airJump && s.vy > 0) this.put('wings', x, -h + 8, 104, 51).alpha = Math.min(1, s.vy / 380);
        if (!grip && s.weapon !== 'bolt' && !s.swimming && !s.swing && !s.climbing && !s.gliding) {
            const recoil = s.hit * 28;
            const gun = this.put(s.weapon, x + facing * (35 - recoil), -h - (s.crouching ? 32 : 58), 50, 42, facing);
            gun.rotation = -facing * recoil * 0.045;
        }
        for (const shot of s.shots) {
            if (shot.blast) {
                const t = 1 - shot.life / 0.26, r = shot.blast * Math.sqrt(t);
                g.circle(shot.x, -shot.h, r).fill({ color: 0xff7428, alpha: 0.6 * (1 - t) })
                    .stroke({ width: 10 * (1 - t), color: 0xffec93, alpha: 1 - t });
                for (let i = 0; i < 14; i++) g.circle(shot.x + r * Math.cos(i * 2.7), -shot.h + r * Math.sin(i * 2.7), 12 * (1 - t)).fill(0xffde41);
            } else if (shot.kind === 'bomb' || shot.kind === 'grenade') {
                this.put(shot.kind, shot.x, -shot.h, 43).rotation = shot.vx ? s.time * 8 : 0;
            } else {
                const laser = shot.kind === 'blaster';
                g.moveTo(shot.x, -shot.h).lineTo(shot.x - shot.vx * 0.055, -shot.h + shot.vy * 0.055)
                    .stroke({ color: laser ? 0x40ffff : 0xffca53, width: 8, alpha: 0.8 });
                g.circle(shot.x, -shot.h, laser ? 7 : 10).fill(laser ? 0xffffff : 0xb77633).stroke({ width: 2, color: 0xffffce });
            }
        }
        const flag = s.checkpoint;
        if (flag) this.put('flag', flag.x - 64, -flag.h - 40, 74, 86);
        for (let i = this.used; i < this.pool.length; i++) this.pool[i].visible = false;
    }

    select(x: number, y: number) {
        const index = this.slots.findIndex(slot => Math.hypot(x - slot.x, y - slot.y) <= slot.width * 0.72);
        return WEAPONS[index] ?? 'bag';
    }

    hud(s: RabbitRun, width: number, height: number, pads: { x: number; y: number; r: number; key: string }[], inset: number) {
        const unit = Math.min(width / 390, height / 330, 1.25);
        this.bag.position.set(width - 49 * unit, height - 165 * unit);
        const attack = pads.find(p => p.key === 'hit')!, jump = pads.find(p => p.key === 'jump')!, drop = pads.find(p => p.key === 'drop')!;
        this.bag.setSize(39 * unit, 39 * unit);
        const ring = this.button.clear();
        ring.circle(this.bag.x, this.bag.y, 29 * unit).fill(0x101014).stroke({color: 0xffd98a, width: 1.5});
        const zone = s.zones.find(z => Math.abs(z.x - s.x) < (z.kind === 'gap' ? z.radius + 320 : z.kind === 'tunnel' ? 209 : 60));
        const skill = s.swing ? 'swing' : s.climbing ? 'climb' : s.gliding ? 'glide' : s.swimming && s.scuba ? 'dive'
            : zone?.kind === 'ladder' ? 'climb' : zone?.kind === 'vine' ? 'swing' : zone?.kind === 'gap' ? 'glide' : undefined;
        this.ability.visible = !!skill && skill !== 'dive';
        this.down.visible = skill === 'dive' || zone?.kind === 'tunnel' || s.swimming;
        this.down.texture = this.texture(s.swimming ? 'mask' : 'tunnel');
        this.down.position.set(drop.x, drop.y);
        this.down.setSize(drop.r * 1.42, drop.r * 1.3);
        this.timer.visible = false;
        if (skill) {
            const pad = skill === 'dive' ? drop : jump;
            this.ability.texture = this.texture(skill === 'climb' ? 'ladder' : skill === 'swing' ? 'vine' : 'glider');
            this.ability.position.set(jump.x, jump.y);
            this.ability.setSize(jump.r * 1.42, jump.r * 1.35);
            const left = s.charge[skill];
            const full = skill === 'dive' ? 36 : 10;
            const amount = left < 0 ? 1 + left / 60 : left / full;
            ring.moveTo(pad.x, pad.y - pad.r + 3).arc(pad.x, pad.y, pad.r - 3, -Math.PI / 2, -Math.PI / 2 + amount * 6.283)
                .stroke({ width: 3, color: left < 0 ? 0xff734c : 0xb7e559 });
            this.timer.visible = left < full - 0.01 || skill === 'dive';
            this.timer.position.set(pad.x, pad.y + pad.r * 0.62);
            this.timer.text = Math.ceil(Math.abs(left)) + 'с';
            if (this.timer.visible) ring.roundRect(this.timer.x - 16, this.timer.y - 9, 32, 18, 8).fill(0x111114);
        }
        this.action.visible = s.entrance >= 0 || s.weapon !== 'bolt';
        this.action.texture = this.texture(PORTALS[s.entrance] ?? s.weapon);
        this.action.position.set(attack.x, attack.y);
        this.action.setSize(attack.r * 1.45, attack.r * 1.45);
        this.rounds.visible = s.weapon !== 'bolt' && s.entrance < 0;
        this.action.alpha = 1;
        if (this.rounds.visible && s.weapon !== 'bolt') {
            const count = s.ammo[s.weapon];
            this.action.alpha = count ? 1 : 0.35;
            this.rounds.text = String(count);
            this.rounds.style.fill = count ? 0xffdf8d : 0xff825d;
            this.rounds.position.set(attack.x, attack.y + attack.r * 0.6);
            ring.roundRect(this.rounds.x - 15, this.rounds.y - 9, 30, 18, 8).fill(0x111114);
        }
        this.menu.visible = s.bagOpen;
        if (!s.bagOpen) return;
        const step = Math.min(72, (width - 34) / 5, (height - 24) / 5.2), y = height / 2 + step * 1.49;
        const g = this.border.clear(), cx = width / 2;
        g.rect(0, -inset, width, height + inset).fill({ color: 0x08051c, alpha: 0.64 });
        g.roundRect(cx - step * 2.5 - 8, y - step * 4, step * 5 + 16, step * 5.1, 22)
            .fill(0x171720).stroke({ width: 2, color: 0xffd173 });
        this.rows.forEach((row, i) => {
            row.text = ['Запаси', 'Реликви   ' + s.relics.length + ' / 5', 'Затвори с докосване извън чантата'][i];
            row.position.set(cx, y + [-3.65, -2.37, 0.77][i] * step);
            row.scale.set(Math.min(1, step / 54));
        });
        this.loot.forEach((icon, i) => {
            icon.position.set(cx + (i < 3 ? (i - 1) * 1.62 - 0.29 : i - 5) * step, y - step * (i < 3 ? 3.06 : 1.76));
            icon.setSize(step * 0.66, step * 0.66);
            icon.alpha = i < 2 || (i === 2 ? s.scuba : s.relics.includes(i - 3)) ? 1 : 0.22;
            if (i < 2) {
                this.counts[i].position.set(icon.x + step * 0.71, icon.y);
                this.counts[i].text = String(i ? s.gems : s.carrots);
            }
        });
        for (const dy of [-2.7, -1.29]) g.moveTo(cx - step * 2.25, y + dy * step).lineTo(cx + step * 2.25, y + dy * step).stroke({color: 0x665238, width: 1});
        this.label.position.set(cx, y - step * 0.91);
        this.label.text = 'Арсенал  •  ' + ['Щит', 'Прашка', 'Бластер', 'Бомба', 'Граната'][WEAPONS.indexOf(s.weapon)];
        this.slots.forEach((slot, i) => {
            slot.position.set(width / 2 + step * (i - 2), y);
            slot.setSize(step * 0.59, step * 0.59);
            const weapon = WEAPONS[i];
            const amount = weapon === 'bolt' ? Infinity : s.ammo[weapon];
            slot.visible = weapon !== 'bolt';
            slot.alpha = amount ? 1 : 0.33;
            const badge = this.stock[i];
            badge.text = weapon === 'bolt' ? '∞' : String(amount);
            badge.style.fill = amount ? 0xffde86 : 0xff825d;
            badge.position.set(slot.x, y + step * 0.34);
            g.circle(slot.x, slot.y, step * 0.44).fill(s.weapon === WEAPONS[i] ? 0x99713d : 0x100e19)
                .stroke({ color: 0xffdc86, width: 1.4 });
            if (weapon === 'bolt') drawShield(g, slot.x, y - step * 0.065, step * 0.48);
        });
    }
}
