import { DOMAdapter, Sprite, Texture } from 'pixi.js';

const SCALE = 3;
const css = (colour: number) => '#' + colour.toString(16).padStart(6, '0');

/** Bake only on a change of orientation or puzzle. The two sprites travel together, but
 * all the faces must cover all the sides when the pieces interlock. */
export function woodenPiece(points: number[], target: number[] | undefined, centre: number[], unit: number,
    index: number, colour: number, gold?: number) {
    const xs = points.filter((_, k) => !(k % 2)), ys = points.filter((_, k) => k % 2);
    const left = Math.min(...xs) - 6, top = Math.min(...ys) - 6;
    const w = Math.ceil(Math.max(...xs) - left + 6), h = Math.ceil(Math.max(...ys) - top + 13);
    const depth = unit * 0.19;
    const surface = (paint: (c: CanvasRenderingContext2D) => void) => {
        const canvas = DOMAdapter.get().createCanvas(w * SCALE, h * SCALE) as HTMLCanvasElement;
        const c = canvas.getContext('2d')!;
        c.scale(SCALE, SCALE);
        c.translate(-left, -top);
        c.lineJoin = 'round';
        paint(c);
        const sprite = new Sprite(Texture.from(canvas, true));
        sprite.position.set(left, top);
        sprite.scale.set(1 / SCALE);
        sprite.once('destroyed', () => sprite.texture.destroy(true));
        return sprite;
    };
    const outline = (c: CanvasRenderingContext2D, y = 0, x = 0) => {
        c.beginPath();
        c.moveTo((xs[0] + xs[1]) / 2 + x, (ys[0] + ys[1]) / 2 + y);
        for (let j = 1; j <= xs.length; j++) {
            const a = j % xs.length, b = (j + 1) % xs.length;
            c.arcTo(xs[a] + x, ys[a] + y, xs[b] + x, ys[b] + y, unit * 0.068);
        }
        c.closePath();
    };
    const wash = (c: CanvasRenderingContext2D, colours: string[]) => {
        const gradient = c.createLinearGradient(left, top, left + w, top + h);
        colours.forEach((v, i) => gradient.addColorStop(i / (colours.length - 1), v));
        c.fillStyle = gradient;
        c.fillRect(left, top, w, h);
    };
    const side = surface(c => {
        c.save();
        outline(c, depth);
        c.shadowBlur = 3 * SCALE;
        c.shadowOffsetY = 2 * SCALE;
        c.shadowColor = '#100301ee';
        c.fillStyle = '#391709';
        c.fill();
        c.restore();
        // Thin bands follow every sloping edge, like exposed end grain.
        const bands = ['#57260e','#9b5022','#c28143','#94471e','#b5682c','#d99851','#ab5e29','#d08a45','#84411b','#eeac60'];
        bands.forEach((v, i) => {
            outline(c, depth * (1 - i / bands.length));
            c.fillStyle = v;
            c.fill();
        });
        c.globalCompositeOperation = 'source-atop';
        wash(c, ['#ffda82aa','#ffbf6333','#30130644','#1c0600a0']);
        for (let x = left; x < left + w; x += 0.75) {
            c.fillStyle = 'rgba(57,17,3,' + (0.13 + 0.12 * Math.sin(x * 13.7)) + ')';
            c.fillRect(x, top, 0.45, h);
        }
    });
    const angle = (p: number[]) => Math.atan2(p[3] - p[1], p[2] - p[0]);
    const cross = (p: number[]) => (p[2] - p[0]) * (p[5] - p[1]) - (p[4] - p[0]) * (p[3] - p[1]);
    const flip = target && cross(points) * cross(target) < 0 ? -1 : 1;
    const turn = angle(points) - (target ? flip * angle(target) : 0);
    const face = surface(c => {
        outline(c);
        c.clip();
        c.fillStyle = css(colour);
        c.fill();
        wash(c, ['#ffdd8a77','#ffdb8822','#75290122','#21060088']);
        c.save();
        c.rotate(turn);
        c.scale(1, flip);
        c.rotate(index * 0.53 + 0.16);
        const span = Math.hypot(w, h);
        for (let y = -span; y < span; y += 0.63) {
            const seed = y * 31 + index;
            c.beginPath();
            for (let x = -span; x <= span + 3; x += 3) {
                const f = Math.sin(x * 0.048 + y * 0.085 + index);
                c.lineTo(x, y + f * 2.4 + Math.sin(x * 0.19 + seed) * 0.38 + Math.sin(x * 0.79 + seed) * 0.2);
            }
            c.lineWidth = 0.18 + 0.44 * Math.abs(Math.sin(seed * 1.6));
            c.strokeStyle = Math.cos(seed * 3) > 0 ? '#3d100427' : '#ffe5a61f';
            c.stroke();
        }
        c.restore();
        if (target) {
            // Trace the same flower in solution coordinates. Light stays at the upper left
            // when the piece turns, so a recessed cut has its bright lip on the lower side.
            const cos = Math.cos(turn), sin = Math.sin(turn);
            for (const [offset, width, ink] of [[0.52, 2.85, '#ffe29fc9'], [0, 2.65, '#431801ed'], [0.34, 1.45, '#a35b29c9']] as const) {
                c.beginPath();
                for (let ring = 1; ring <= 9; ring++) {
                    for (let k = 0; k <= 240; k++) {
                        const a = k * Math.PI / 120;
                        const r = ring * 0.55 + 0.18 * Math.sin(7 * a + ring * 0.35);
                        const x = unit * (r * Math.cos(a) + centre[0] - target[0]);
                        const y = unit * (r * Math.sin(a) + centre[1] - target[1]) * flip;
                        const u = x * cos - y * sin + offset * 0.65, v = x * sin + y * cos + offset;
                        if (k) c.lineTo(u, v);
                        else c.moveTo(u, v);
                    }
                }
                c.strokeStyle = ink;
                c.lineWidth = width;
                c.stroke();
            }
        }
        // A rounded bevel: shifted outlines leave a narrow lit shoulder and a shaded foot.
        for (const [offset, ink] of [[2.3,'#fff0bd55'],[1.4,'#fff9d879'],[0.65,'#fff7ca99'],[-2,'#38120247'],[-1,'#2c0c0066']] as const) {
            outline(c, offset, offset * 0.5);
            c.rect(left, top, w, h);
            c.fillStyle = ink;
            c.fill('evenodd');
        }
        outline(c);
        c.lineWidth = gold === undefined ? 1.5 : 3.6;
        c.strokeStyle = gold === undefined ? '#6a300dc9' : css(gold);
        c.stroke();
    });
    return { face, side };
}
