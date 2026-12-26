import { Graphics } from 'pixi.js';
import type { RabbitRun } from './RabbitView';

/** All coordinates are relative to the lake, behind the pickups and the player. */
export function reef(g: Graphics, s: RabbitRun, center: number, depth: number) {
    g.clear();
    const lake = s.zones.find(z => z.kind === 'lake' && Math.abs(z.x - s.x) < 1500);
    if (!lake || s.h > 440) return;
    g.x = lake.x;
    const t = s.time;
    const visible = (y: number) => y + s.h < 620 && y + s.h > -560;
    function light(x: number, y: number, length: number, spread: number) {
        for (let i = 0; i < 6; i++) {
            const a = x + (i - 2.5) * spread + 10 * Math.sin(t * .58 + i);
            const b = a + Math.sin(t * .42 + i * .35) * spread - length * .18;
            const w = spread * (.28 + .11 * Math.sin(t + i));
            for (let j = 0; j < 3; j++) {
                const f = 1 - .22 * j, u = y + length * f, v = a + (b - a) * f;
                g.poly([a-w,y,a+w,y,v+2*w,u,v-2*w,u]).fill({color:0xbffff6,alpha:.015+.012*(1+Math.sin(t+i*3))});
            }
        }
    }
    function grass(x: number, y: number, size: number) {
        for (let i = -3; i <= 3; i++) {
            const h = size * (1 - .11 * Math.abs(i)), bend = Math.sin(t*1.6 + i*.8 + x);
            const tip = x + i*h*.24 + bend*h*.18, mid = x + i*h*.12 - bend*h*.21;
            g.moveTo(x,y).bezierCurveTo(x+i*5,y-h*.28,mid-13,y-h*.62,tip,y-h)
                .bezierCurveTo(mid+16,y-h*.53,x+i*4+7,y-h*.19,x,y)
                .fill({color:i%2 ? 0x159585 : 0x57b958,alpha:.83});
            g.moveTo(x,y).quadraticCurveTo(mid,y-h*.56,tip,y-h).stroke({color:0xbcf075,width:1.2,alpha:.58});
        }
    }
    function shoal(x: number, y: number, reach: number) {
        for (let i = 0; i < 5; i++) {
            const p = t*.48 + y + i*.23, a = x + reach*Math.sin(p), b = y + 22*Math.sin(t*1.7+i*2+y)+i*4;
            const k = .63+i*.13, d = k*Math.tanh(5*Math.cos(p)), tail = a-d*(21+5*Math.sin(t*8+i));
            const color = i%2 ? 0xffaa44 : 0x37dce7;
            g.poly([a-9*d,b,tail,b-8*k,tail+3*d,b,tail,b+8*k]).fill({color,alpha:.8});
            g.ellipse(a,b,13*Math.abs(d)+2,7*k).fill({color,alpha:.92});
            g.ellipse(a,b+3*k,11*Math.abs(d),2.6*k).fill({color:0xffffcd,alpha:.63});
            g.circle(a+8*d,b-k,2.1*k).fill(0x08324c);
        }
    }
    // In the submerged relic rooms, keep the solid walls fixed to the collision layer.
    // Rays and fish lag behind the camera, while nearby plants pass faster.
    const dive = s.room === 4 ? Math.max(0, Math.min(1, depth / 300)) : 0;
    const dx = (x: number) => dive * Math.max(-350, Math.min(350, center - lake.x - x));
    const dy = (y: number) => dive * Math.max(-400, Math.min(400, depth - y));
    for (const [y,span] of [[25,62],[384,43],[790,39],[1170,18],[1486,40]]) {
        if (!visible(y + 140 + .38 * dy(y))) continue;
        const x = y === 1486 ? 770 : 0;
        light(x + .38 * dx(x), y === 25 || y === 1486 ? y : y + .38 * dy(y), y===25?168:280,span);
        shoal(x + .18 * dx(x), y + 93 + .18 * dy(y + 93), span*2.35);
    }
    for (const [x,y,h] of [[-207,203,87],[224,197,72],[-145,631,97],[152,1030,104],
        [-39,1820,75],[225,1860,91],[524,1862,69],[815,1856,102]]) {
        if (visible(y)) grass(x - .15 * dx(x), y - .15 * dy(y), h);
    }
    if (visible(1773)) shoal(390 + .18 * dx(390), 1745 + .18 * dy(1745), 300);
}
