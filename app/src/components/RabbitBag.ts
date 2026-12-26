import { WORLDS } from './RabbitRegions';
import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import type { RabbitRun } from './RabbitView';
import type { RabbitWeapon, KitArt } from './RabbitKit';

const gold = 0xffda83, ivory = 0xfff5dc, aqua = 0x70eed9;
const tabs = ['Арсенал', 'Запаси', 'Реликви', 'Карта', 'Статистика'];
const relics = ['key', 'acorn', 'feather', 'moon', 'sun'] as const;
export const WEAPONS = ['bolt', 'sling', 'blaster', 'bomb', 'grenade'] as const;
const names = ['Щит', 'Прашка', 'Бластер', 'Бомба', 'Граната'];
const iconKey = (key: RabbitWeapon) => key === 'bolt' ? 'shield' : key;
type Art = (name: KitArt) => Texture;

/** Fixed design coordinates. Rebuild only on opening, switching tabs or changing rooms. */
export class RabbitBag extends Container {
    private readonly shade = this.addChild(new Graphics());
    private readonly page = this.addChild(new Container());
    private tab = 0;
    private dirty = true;
    private readonly slots: {x:number; y:number; key:RabbitWeapon}[] = [];
    constructor(private readonly art: Art) { super(); }

    select(x: number, y: number): RabbitWeapon | 'bag' | undefined {
        x = (x - this.page.x) / this.page.scale.x;
        y = (y - this.page.y) / this.page.scale.x;
        if (x < 0 || x > 368 || y < 0 || y > 458 || (x > 312 && y < 52)) return 'bag';
        if (y >= 53 && y <= 103) {
            this.tab = Math.max(0, Math.min(4, Math.floor((x - 9) / 70)));
            this.dirty = true;
        } else if (this.tab === 0) return this.slots.find(p => Math.hypot(p.x - x,p.y - y) < 52)?.key;
    }

    private caption(value: string, x: number, y: number, size = 15, fill = ivory) {
        const text = this.page.addChild(new Text({text: value, style: {fontFamily:'Arial',fontWeight:'bold',fontSize:size,fill,align:'center'}}));
        text.anchor.set(.5);
        text.position.set(x,y);
    }

    private icon(key: KitArt, x: number, y: number, size: number, alpha = 1) {
        const sprite = this.page.addChild(new Sprite(this.art(key)));
        sprite.anchor.set(.5);
        sprite.position.set(x,y);
        sprite.setSize(size,size);
        sprite.alpha = alpha;
    }

    layout(s: RabbitRun, w: number, h: number, inset: number) {
        this.visible = s.bagOpen;
        if (!this.visible) { this.dirty = true; return; }
        const k = Math.min(1.3, (w-16)/368, (h-14)/458);
        this.page.scale.set(k);
        this.page.position.set((w-368*k)/2,(h-458*k)/2);
        this.shade.clear().rect(0,-inset,w,h+inset).fill({color:0x08051c,alpha:.64});
        if (!this.dirty) return;
        this.dirty = false;
        this.slots.length = 0;
        for (const child of this.page.removeChildren()) child.destroy();
        const g = this.page.addChild(new Graphics());
        const region = WORLDS[s.level - 2];
        const panel = [0x121825, 0x321f18, 0x0b2540, 0x092e33, 0x231433][s.level - 1];
        g.roundRect(0,0,368,458,22).fill(panel).stroke({color:gold,width:2});
        if (region) this.icon(region.cluster, 35, 28, 38);
        this.icon('bag',125,28,34);
        this.caption('Раница',193,28,22,gold);
        g.circle(340,27,15).fill(0x263344).stroke({color:0x88754e,width:1});
        this.caption('×',340,26,23);
        tabs.forEach((name,i) => {
            const x = 44+i*70;
            g.roundRect(x-34,55,68,42,10).fill(i===this.tab ? gold : 0x253349);
            this.caption(name,x,76,i===4 ? 11 : 13,i===this.tab ? 0x342410 : ivory);
        });
        if (this.tab === 0) {
            this.caption('Избери оръжие или щит',184,125,17,gold);
            WEAPONS.forEach((key,i) => {
                const x = i<3 ? 73+i*111 : 128+(i-3)*112, y = i<3 ? 191 : 334;
                this.slots.push({x,y,key});
                const selected = key === s.weapon, count = key === 'bolt' ? Infinity : s.ammo[key];
                g.circle(x,y,42).fill(selected ? 0x775226 : 0x080f1c).stroke({color:selected ? gold : 0x89724d,width:selected ? 3 : 1.5});
                this.icon(iconKey(key),x,y,65,count ? 1 : .35);
                this.caption(names[i],x,y+58,16,selected ? gold : ivory);
                this.caption(key==='bolt' ? '∞' : String(count),x,y+81,19,count ? aqua : 0xff9666);
            });
        } else if (this.tab === 1) {
            const items = ['carrot','gem','mask','glider'] as const;
            items.forEach((key,i) => {
                const x = 100+i%2*168, y = 172+Math.floor(i/2)*164;
                g.roundRect(x-76,y-57,152,152,16).fill(0x202c3f);
                this.icon(key,x,y,80,i===2 && !s.scuba ? .3 : 1);
                this.caption(['Моркови','Диаманти','Акваланг','Делтапланер'][i],x,y+50);
                this.caption([String(s.carrots),String(s.gems),s.scuba ? 'Наличен' : 'Скрит', Math.ceil(Math.abs(s.charge.glide))+' сек.'][i],x,y+75,17,gold);
            });
        } else if (this.tab === 2) {
            this.caption('Тайни реликви   '+s.relics.length+' / 5',184,127,18,gold);
            relics.forEach((key,i) => {
                const y = 171+i*58, found = s.relics.includes(i);
                g.roundRect(18,y-25,332,51,12).fill(0x202c3f);
                this.icon(key,50,y,44,found ? 1 : .55);
                this.caption(['Ключ','Жълъд','Перо','Луна','Слънце'][i],120,y,16,found ? aqua : gold);
                this.caption(found ? 'Събрано' : ['Лавова кула','Гъбена гора','Леден връх','Лунни руини','Храм на Ра'][i],263,y,14);
            });
        } else if (this.tab === 3) this.map(g,s);
        else {
            this.caption('Ниво '+s.level+'  •  Всички пътеки',184,130,17,gold);
            const rows = [['Победени врагове',s.kills,s.totals.kills],['Моркови',s.carrots,s.totals.carrots],
                ['Диаманти',s.gems,s.totals.gems],['Реликви',s.relics.length,5]] as const;
            rows.forEach(([title,n,total],i) => {
                const y = 176+i*70;
                this.caption(title,113,y,16);
                this.caption(n+' / '+total,287,y,17,gold);
                g.roundRect(32,y+18,304,10,5).fill(0x070b13);
                if (n) g.roundRect(32,y+18,Math.max(8,304*Math.min(1,n/total)),10,5).fill(aqua);
            });
        }
    }

    private map(g: Graphics, s: RabbitRun) {
        const forest = s.room < 0, rows = forest ? 4 : 1;
        const end = Math.max(s.end,...s.items.map(i => i.x));
        const returning = s.room === 4 && s.relics.includes(4);
        // The forest marker stays at the entrance while exploring its trail.
        const progress = Math.min(1, (forest ? s.x : s.doors[s.room]) / s.totals.end);
        this.caption('До портата остават '+Math.ceil(100*(1-progress))+'%',184,121,16,gold);
        g.roundRect(23,140,322,8,4).fill(0x050a12);
        g.roundRect(23,140,Math.max(7,322*progress),8,4).fill(aqua);
        const point = (x:number) => {
            const f = Math.max(0,Math.min(1,x/end))*rows;
            const row = Math.min(rows-1,Math.floor(f));
            return {x:38+(f-row)*305,y:forest ? 186+row*58 : 214};
        };
        for (let i=0;i<rows;i++) {
            const y = point(i*end/rows).y;
            this.caption(String(i+1),17,y,13,gold);
            g.roundRect(33,y-2,315,4,2).fill(0x536b73);
            g.poly([344,y-5,352,y,344,y+5]).fill(gold);
        }
        // Keep nearby icons legible while their leaders point to exact positions.
        const pins: {key: KitArt; x: number; y: number; above: boolean; alpha: number}[] = [];
        for (const z of s.zones) if (z.kind==='lake'||z.kind==='gap') {
            const p = point(z.x);
            pins.push({...p,key:z.kind==='lake'?'mask':'glider',above:false,alpha:1});
        }
        for (const item of s.items) {
            if (item.taken) continue;
            const p = point(item.x);
            if (item.kind==='carrot'||item.kind==='gem') g.circle(p.x,p.y,2).fill(item.kind==='carrot'?0xff984c:0x53dfff);
            else if (item.kind!=='coin') pins.push({...p,key:item.kind,above:item.kind==='chest',alpha:1});
        }
        if (forest) s.doors.forEach((x,i) => {
            const p = point(x);
            const done = i===5 ? s.scuba : s.relics.includes(i);
            pins.push({...p,key:relics[i] ?? 'tank',above:false,alpha:done ? .28 : 1});
        });
        for (const above of [true,false]) for (let row=0; row<rows; row++) {
            const y = point(row*end/rows).y;
            const lane = pins.filter(p => p.above===above && p.y===y).sort((a,b) => a.x-b.x);
            let edge = 37;
            lane.forEach((p,i) => {
                const x = Math.min(343-24*(lane.length-1-i),Math.max(edge,p.x));
                const dy = above ? -16 : 16;
                g.moveTo(p.x,y).lineTo(x,y+dy).stroke({color:gold,width:1,alpha:.5});
                this.icon(p.key,x,y+dy,p.key==='chest'?25:21,p.alpha);
                edge = x+24;
            });
        }
        const pos = point(s.x);
        g.circle(pos.x,pos.y,7).fill(0x172b32).stroke({color:ivory,width:2});
        g.circle(pos.x,pos.y,4).fill(aqua);
        if (!forest) {
            this.caption(WORLDS[s.level - 2]?.names[s.room] ?? ['Лавова кула','Гъбена гора','Леден връх','Лунни руини','Храм на Ра','Коралова пещера'][s.room],184,172,18,gold);
            this.icon(relics[s.room] ?? 'tank',184,295,58);
            this.caption(returning ? 'Плувай наляво и изплувай в езерото' : s.room===4 ? 'Слънцето е след подводния тунел' : 'Наградата е в края на пътеката',184,351,15);
        }
        this.caption('◉  Ти',57,408,14,aqua);
        this.icon('chest',121,408,25);
        this.caption('Муниции',170,408,13);
        this.icon('mask',245,408,24);
        this.caption('Гмуркане',295,408,13);
        this.caption(forest?'Реликвите отбелязват тайните врати':returning?'Върни се през тунела':'Следвай пътеката надясно',184,435,14,gold);
    }
}
