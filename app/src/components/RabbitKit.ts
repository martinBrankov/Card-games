import { REGIONAL_ART, TRAIL_SUPPORTS, WORLDS } from './RabbitRegions';
import { RabbitBag, WEAPONS } from './RabbitBag';
import { MeshRope, Point, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { RabbitRun, RabbitItem } from './RabbitView';

export const RABBIT_KIT = ['bag', 'bomb', 'grenade', 'sling', 'blaster', 'mask', 'tank', 'glider', 'vine', 'ladder', 'tunnel', 'chest', 'coral', 'flag', 'wings', 'bolt', 'lavaDoor', 'groveDoor', 'iceDoor', 'moonDoor', 'sunDoor', 'reefDoor', 'lake', 'bough', 'log', 'sprig', 'cliff', 'gorge', 'grotto', 'shaft', 'deepbank', 'passage', 'vineCrown', 'meadow', 'stones', 'vineStrip', 'map', 'shield', 'openChest', 'dormant', 'goldenLeaves', 'amber', 'amberShelf', 'glacier', 'glacierShelf', 'lagoon', 'lagoonShelf', 'tempest', 'tempestShelf', ...REGIONAL_ART] as const;
export const PORTALS = RABBIT_KIT.slice(16, 22);
export { WEAPONS };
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
    testing: boolean;
    completed: number;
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

export type KitArt = Kit | 'carrot' | 'gem' | 'key' | 'acorn' | 'feather' | 'moon' | 'sun' | 'heart';

/** Draw only nearby equipment. Keep sprites pooled across frames and room changes. */
export class RabbitKit {
    private readonly pool: Sprite[] = [];
    private used = 0;
    private readonly vines = new Map<number, { mesh: MeshRope; points: Point[] }>();
    private readonly effects: Graphics;
    private readonly water: Graphics;
    readonly bag: Sprite;
    private readonly button: Graphics;
    private readonly ability: Sprite;
    private readonly timer: Text;
    private readonly rounds: Text;
    private readonly down: Sprite;
    private readonly action: Sprite;
    private readonly menu: RabbitBag;
    private readonly aura: Graphics;
    private readonly notice: Container;
    private lastChest = -Infinity;

    constructor(private readonly world: Container, private readonly rigging: Container, ui: Container, private readonly texture: (name: KitArt) => Texture) {

        this.aura = rigging.addChild(new Graphics());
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
        this.notice = ui.addChild(new Container());
        const bg = this.notice.addChild(new Graphics());
        bg.roundRect(-161,0,322,90,18).fill({color:0x101827,alpha:.96}).stroke({width:1.6,color:0xffda83});
        const title = text(this.notice,15);
        title.text = 'Получени боеприпаси';
        title.y = 17;
        WEAPONS.slice(1).forEach((key,i) => {
            const sprite = icon(this.notice,key);
            sprite.position.set(-133+i*78,57);
            sprite.setSize(39,39);
            const amount = text(this.notice,18);
            amount.position.set(sprite.x+36,57);
            this.awards.push(amount);
        });
        this.menu = ui.addChild(new RabbitBag(texture));
    }

    private readonly awards: Text[] = [];

    beginChests() {
        this.aura.clear();
        this.lastChest = -Infinity;
    }

    chest(sprite: Sprite, item: RabbitItem, s: RabbitRun) {
        const age = item.openedAt === undefined ? Infinity : s.time-item.openedAt;
        const gear = item.kind === 'tank';
        if (!gear && item.taken) this.lastChest = Math.max(this.lastChest,item.openedAt ?? -Infinity);
        sprite.visible = !item.taken || age < 1.5;
        if (!sprite.visible) return;
        const x = item.x, phase = s.time*2.7+x;
        const y = (gear ? 59-item.h : 18-item.h) + Math.sin(phase)*7;
        sprite.y = y;
        const open = item.taken && age >= .12;
        sprite.texture = this.texture(open ? 'openChest' : 'chest');
        const pop = item.taken ? Math.sin(Math.min(1,age/.32)*Math.PI) : 0;
        sprite.setSize(68+pop*12,(open ? 74 : 68)*(1+pop*(open ? .16 : -.16)));
        if (gear) sprite.scale.set(sprite.scale.x*1.25,sprite.scale.y*1.25);
        sprite.alpha = item.taken ? Math.min(1,(1.5-age)*2) : 1;
        if (Math.abs(s.x-x)>1050 || Math.abs(s.h-item.h)>760) return;
        const g = this.aura, alpha = sprite.alpha;
        const color = open ? 0xffdd66 : 0x4ffff5;
        for (let i=0;i<5;i++) g.circle(x,y-33,37+i*5+pop*23).fill({color,alpha:alpha*.054});
        g.ellipse(x,y-3,33+4*Math.sin(phase),6).stroke({color,width:2,alpha:.68*alpha});
        for (let i=0;i<14;i++) {
            const a = i*2.4+phase, t = (s.time*.67+i*.27)%1;
            const px = x+(39+pop*23)*Math.cos(a), py = y+Math.sin(a)*8-t*(open ? 110 : 81);
            g.circle(px,py,1.3+1.6*t).fill({color:i%2 ? color : 0xffec94,alpha:alpha*Math.sin(t*Math.PI)});
        }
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
        const world = WORLDS[s.level - 2];
        const id = (s.level * 10 + s.room) * 100000 + z.x;
        let rope = this.vines.get(id);
        if (!rope) {
            const points = Array.from({ length: 25 }, () => new Point());
            const mesh = this.rigging.addChild(new MeshRope({ texture: this.texture(world?.ropes[s.room] ?? world?.chain ?? 'vineStrip'), width: world ? 29 : 107, points }));
            rope = { mesh, points };
            this.vines.set(id, rope);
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
                            .stroke({ width: 32 - i * 3, color: i % 2 ? 0xfff6cd : [0xe04715, 0xb14d14, 0x209feb, 0xff4664, 0x982fde][s.level - 1] });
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
                if (s.level === 1) water.moveTo(z.x - 350, y).lineTo(z.x + 350, y)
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
        return this.menu.select(x,y);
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
        const region = WORLDS[s.level - 2];
        this.down.texture = this.texture(s.swimming ? 'mask' : region?.arch ?? 'tunnel');
        this.down.position.set(drop.x, drop.y);
        this.down.setSize(drop.r * 1.42, drop.r * 1.3);
        this.timer.visible = false;
        if (skill) {
            const pad = skill === 'dive' ? drop : jump;
            this.ability.texture = this.texture(skill === 'climb' ? region?.climbs[s.room] ?? region?.rungs ?? 'ladder' : skill === 'swing' ? TRAIL_SUPPORTS[s.level - 2]?.[s.room] ?? region?.pillar ?? 'vine' : 'glider');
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
        this.action.visible = true;
        this.action.texture = this.texture((s.entrance >= 0 ? region?.door ?? PORTALS[s.entrance] : undefined) ?? (s.weapon === 'bolt' ? 'shield' : s.weapon));
        this.action.position.set(attack.x, attack.y);
        this.action.setSize(attack.r * 1.45, attack.r * 1.45);
        this.rounds.visible = s.weapon !== 'bolt' && s.entrance < 0;
        this.action.alpha = 1;
        if (this.rounds.visible && s.weapon !== 'bolt') {
            this.action.y -= attack.r * .2;
            this.action.setSize(attack.r*1.12,attack.r*1.12);
            const count = s.ammo[s.weapon];
            this.action.alpha = count ? 1 : 0.35;
            this.rounds.text = String(count);
            this.rounds.style.fill = count ? 0xffdf8d : 0xff825d;
            this.rounds.scale.set(Math.min(1,unit));
            this.rounds.position.set(attack.x, attack.y + attack.r * 0.69);
            ring.roundRect(this.rounds.x - 15, this.rounds.y - 9, 30, 18, 8).fill(0x111114);
        }
        const age = s.time - this.lastChest;
        this.notice.visible = age < 3.2 && !s.bagOpen;
        if (this.notice.visible) {
            this.notice.alpha = Math.min(1,age*8,(3.2-age)*3);
            this.notice.position.set(width/2,58+12*this.notice.alpha);
            this.notice.scale.set(Math.min(1.18,(width-16)/322));
            this.awards.forEach((text,i) => {
                const key = WEAPONS[i+1];
                if (key !== 'bolt') text.text = '+' + s.refill[key];
            });
        }
        this.menu.layout(s,width,height,inset);
    }
}
