import { Container, Graphics, Sprite, type Texture } from 'pixi.js';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

// Coordinates on the 1024 × 1536 painting. The first level nourishes the lower left limb.
const veins = [
    { start: 1.14, duration: 1.24, path: [[515,668],[465,658],[435,614],[418,556],[388,536],[348,531],[312,547],[277,549],[235,524],[195,488],[157,477]] },
    { start: 1.83, duration: .83, path: [[388,536],[372,509],[329,491],[305,459],[292,423],[262,398],[240,375]] },
    { start: 2.19, duration: .7, path: [[305,459],[321,437],[344,430],[365,416]] },
    { start: 2.12, duration: .85, path: [[277,549],[242,558],[205,546],[165,530],[124,538]] },
    { start: 2.22, duration: .76, path: [[277,549],[259,576],[222,589],[206,609]] },
    { start: 1.96, duration: .81, path: [[388,536],[363,508],[366,477],[397,451]] },
];
const buds = [
    [354,505,118,2.1], [298,477,136,2.36], [213,502,169,2.46], [274,524,124,2.58],
    [283,419,158,2.63], [324,452,146,2.76], [372,479,104,2.88],
    [172,548,159,2.98], [219,577,136,3.10], [136,508,100,3.2], [316,401,101,3.28],
];

function star(g: Graphics, x: number, y: number, r: number, alpha: number) {
    g.circle(x,y,r*1.6).fill({color:0xffae19,alpha:alpha*.22});
    g.poly([x,y-r,x+r*.2,y-r*.18,x+r*.8,y,x+r*.2,y+r*.18,x,y+r,x-r*.2,y+r*.18,x-r*.8,y,x-r*.2,y-r*.18])
        .fill({color:0xfffee2,alpha});
}

/** All layers use the same local coordinates as the painted tree, including during resize. */
export class RabbitOak extends Container {
    private readonly light = this.addChild(new Graphics());
    private readonly leaves: Sprite[];
    private readonly sparks = this.addChild(new Graphics());
    private readonly relics: Sprite[];

    private readonly tracks: typeof veins;
    private readonly foliage: number[][];
    constructor(foliage: Texture, treasures: Texture[], level: number) {
        super();
        // Remap the lower limb onto the four other forks of the painted oak.
        const project = (x:number,y:number) => {
            const up = clamp((655-y)/115);
            if (level===1) return [x,y];
            if (level===5) return [1024-x,y];
            if (level===3) return [512+(x-267)*.72*up, y-up*(235+(355-x)*.32)];
            const px = x+up*30, py = y-up*(171+(365-x)*.56);
            return [level===2 ? px : 1024-px, py];
        };
        this.tracks = veins.map(v => ({...v,path:v.path.map(([x,y])=>project(x,y))}));
        this.foliage = buds.map(([x,y,w,t]) => [...project(x,y),w,t]);
        this.leaves = buds.map(() => {
            const leaf = this.addChildAt(new Sprite(foliage), this.getChildIndex(this.sparks));
            leaf.anchor.set(.5,.8);
            return leaf;
        });
        this.relics = treasures.map(texture => {
            const item = this.addChild(new Sprite(texture));
            item.anchor.set(.5);
            return item;
        });
    }

    draw(time: number) {
        const g = this.light.clear(), fx = this.sparks.clear();
        const converge = ease((time-.28)/1.05);
        const fade = 1-ease((time-3.35)/1.5);
        this.relics.forEach((item,i) => {
            item.visible = converge < 1;
            if (!item.visible) return;
            const a = i*Math.PI*.4 + time*1.85;
            const radius = 205*(1-converge);
            item.position.set(515+radius*Math.cos(a),668+radius*.73*Math.sin(a));
            const size = 86*(1-converge*.8);
            item.setSize(size,size);
            item.alpha = ease(time*5);
            for (let j=0;j<13;j++) {
                const b = a-j*.06;
                g.circle(515+radius*Math.cos(b),668+radius*.73*Math.sin(b),16-j)
                    .fill({color:0xffea72,alpha:item.alpha*(1-j/13)*.75});
            }
        });
        if (time < 2.1) {
            const pulse = Math.sin(Math.PI*clamp((time-.73)/1.36));
            for (let i=1;i<=16;i++) g.circle(515,668,(40+13*i)*pulse).fill({color:0xffef87,alpha:.14*pulse});
            g.circle(515,668,285*ease((time-1.1)/.94)).stroke({width:5,color:0xfff6ad,alpha:pulse});
            star(fx,515,668,117*pulse,pulse);
        }
        for (const {start,duration,path} of this.tracks) {
            const p = clamp((time-start)/duration);
            if (!p) continue;
            const at = p*(path.length-1);
            const i = Math.min(path.length-2,Math.floor(at));
            const x = path[i][0]+(at-i)*(path[i+1][0]-path[i][0]);
            const y = path[i][1]+(at-i)*(path[i+1][1]-path[i][1]);
            for (const [width,color,alpha] of [[36,0xffac20,.22],[15,0xffd12e,.62],[5,0xfffee0,1]]) {
                g.moveTo(path[0][0],path[0][1]);
                for (let j=1;j<=i;j++) g.lineTo(path[j][0],path[j][1]);
                g.lineTo(x,y).stroke({width,color,alpha:alpha*(.22+.78*fade),join:'round',cap:'round'});
            }
            if (p<1) star(fx,x,y,31,1);
        }
        this.leaves.forEach((leaf,i) => {
            const [x,y,width,start] = this.foliage[i];
            const t = clamp((time-start)/.78);
            leaf.visible = t>0;
            if (!leaf.visible) return;
            const scale = width/leaf.texture.width * (ease(t*1.5)+.1*Math.sin(t*Math.PI));
            leaf.position.set(x,y);
            leaf.scale.set(i%2 ? -scale : scale,scale);
            leaf.rotation = .16*Math.sin(i*4.4)+.32*(1-t)*Math.cos(i*3);
            if (t<1) star(fx,x,y-28,42*Math.sin(t*Math.PI),1-t);
        });
        for (let i=0;i<80;i++) {
            const [x,y,w,start] = this.foliage[i%buds.length];
            const p = (time-start-i%7*.07)/1.43;
            if (p<=0 || p>=1) continue;
            star(fx,x+Math.cos(i*2.35)*w*(.18+.58*p),y-17-p*(65+i%6*18),5+i%11,Math.sin(p*Math.PI)*fade);
        }
    }
}
