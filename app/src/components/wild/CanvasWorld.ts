import { Mesh, Vector3, Color } from 'three';
import { Beast } from './animals';
import { camps, colors, distance, height, props, random, stream, type Valley } from './valley';

type Screen = { x: number; y: number; depth: number; scale: number };
type Face = { a: Screen; b: Screen; c: Screen; color: string; depth: number };

/** CPU projection for browsers without WebGL. Uses the same articulated animal meshes, terrain and simulation. */
export class CanvasWorld {
    canvas = document.createElement('canvas');
    private ctx = this.canvas.getContext('2d', { alpha: false })!;
    private w = 1;
    private h = 1;
    private focal = 1;
    private eye = new Vector3();
    private sin = 0;
    private cos = 1;
    private tilt = 0;
    private level = 1;
    private beasts: Beast[] = [];
    private sky: CanvasGradient | undefined;
    private readonly tint = new Color();
    private readonly v = new Vector3();
    private readonly light = new Vector3(0.6, 0.9, -0.4).normalize();
    resize(w: number, h: number) {
        this.w = w;
        this.h = h;
        const d = Math.min(devicePixelRatio || 1, 1.35, Math.sqrt(1100000 / (w * h)));
        this.canvas.width = Math.round(w * d);
        this.canvas.height = Math.round(h * d);
        this.ctx.setTransform(d, 0, 0, d, 0, 0);
        this.focal = h / (2 * Math.tan(((w < h ? 32 : 26.5) * Math.PI) / 180));
        this.sky = this.ctx.createLinearGradient(0, 0, 0, h * 0.53);
        this.sky.addColorStop(0, '#69b1e4');
        this.sky.addColorStop(0.64, '#ffecbc');
        this.sky.addColorStop(1, '#ffdb98');
    }
    private camera(s: Valley) {
        const p = s.animals[0],
            arm = this.w < this.h ? 7.4 : 6.95;
        this.sin = Math.sin(s.yaw);
        this.cos = Math.cos(s.yaw);
        const elevation = 0.294 + s.pitch,
            back = arm * Math.cos(elevation);
        const x = p.x - this.sin * back,
            z = p.z + this.cos * back;
        const base = Math.max(0, height(p.x, p.z)) + 1.08;
        const y = Math.max(base + Math.sin(elevation) * arm, height(x, z) + 0.75);
        this.eye.set(x, y, z);
        const pitch = Math.atan2(y - base, back) - (this.w < this.h ? 0.165 : 0.131);
        this.tilt = Math.sin(pitch);
        this.level = Math.cos(pitch);
    }
    private point(x: number, y: number, z: number): Screen {
        const dx = x - this.eye.x,
            dz = z - this.eye.z,
            dy = y - this.eye.y;
        const front = dx * this.sin - dz * this.cos,
            depth = front * this.level - dy * this.tilt;
        const scale = this.focal / Math.max(0.15, depth);
        return {
            x: this.w * 0.5 + (dx * this.cos + dz * this.sin) * scale,
            y: this.h * 0.5 - (dy * this.level + front * this.tilt) * scale,
            depth,
            scale,
        };
    }
    project(x: number, y: number, z: number) {
        const q = this.point(x, y, z);
        if (q.depth > 0.5 && q.x > 0 && q.x < this.w && q.y > 0 && q.y < this.h) return q;
    }
    private polygon(color: string, ...xy: number[]) {
        const c = this.ctx;
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(xy[0], xy[1]);
        for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1]);
        c.closePath();
        c.fill();
    }
    private oval(x: number, y: number, w: number, h: number, fill: string) {
        const c = this.ctx;
        c.fillStyle = fill;
        c.beginPath();
        c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
        c.fill();
    }
    private horizon(s: Valley) {
        const c = this.ctx,
            w = this.w,
            h = this.h,
            line = h / 2 - (this.focal * this.tilt) / this.level;
        c.fillStyle = this.sky!;
        c.fillRect(0, 0, w, h);
        const sun = this.project(this.eye.x + 22, this.eye.y + 45, this.eye.z - 145);
        if (sun) {
            const glow = c.createRadialGradient(sun.x, sun.y, 1, sun.x, sun.y, h * 0.24);
            glow.addColorStop(0, '#fffed9');
            glow.addColorStop(1, '#ffedb000');
            c.fillStyle = glow;
            c.fillRect(0, 0, w, h);
            this.oval(sun.x, sun.y, h * 0.047, h * 0.047, '#fffdf1');
        }
        for (let layer = 0; layer < 2; layer++) {
            const rand = random(18 + layer);
            for (let i = 0; i < 60; i++) {
                const angle = (i * Math.PI) / 30 - s.yaw;
                const peak = (0.07 + rand() * 0.16) * (layer ? 0.56 : 1),
                    width = 0.15 + rand() * 0.15;
                if (Math.cos(angle) < 0.1) continue;
                const x = w / 2 + Math.tan(angle) * this.focal,
                    y = line - h * peak;
                const base = line + h * 0.13,
                    r = width * this.focal;
                this.polygon(layer ? '#638e80' : '#90a9ac', x - r, base, x, y, x + r, base);
                this.polygon(layer ? '#4c7f72' : '#718f99', x - r, base, x, y, x - 0.19 * r, y + 0.55 * (base - y), x + 0.08 * r, base);
                if (!layer && peak > 0.145) {
                    const d = (base - y) * 0.24;
                    this.polygon(
                        '#fffaf0',
                        x - 0.24 * r,
                        y + d,
                        x,
                        y,
                        x + 0.24 * r,
                        y + d,
                        x + 0.07 * r,
                        y + d * 0.74,
                        x,
                        y + d * 1.14,
                        x - 0.09 * r,
                        y + d * 0.72,
                    );
                }
            }
        }
        c.fillStyle = '#87a855';
        c.fillRect(0, line + h * 0.072, w, h);
    }
    /** Back-to-front ground strips, sampled in camera space with a finer step near the paws. */
    private ground() {
        const c = this.ctx;
        let previous: Screen[] = [];
        const width = (this.w / this.focal) * 0.65 + 0.26;
        for (let d = 106; d > 0.24; d -= Math.max(0.48, d * 0.096)) {
            const row: Screen[] = [];
            for (let j = 0; j <= 32; j++) {
                const offset = (j / 16 - 1) * (width * d + 4);
                const x = this.eye.x + this.sin * d + this.cos * offset,
                    z = this.eye.z - this.cos * d + this.sin * offset;
                const y = height(x, z),
                    p = this.point(x, Math.max(0, y), z);
                row.push(p);
                if (!previous.length || !j) continue;
                const a = previous[j - 1],
                    b = previous[j],
                    e = row[j - 1];
                if (p.x < 0 || e.x > this.w || Math.min(a.y, b.y) > this.h) continue;
                const shade = Math.round((Math.sin(x * 0.25) + Math.cos(z * 0.44)) * 5);
                const color = d > 50 ? '#93af72' : `rgb(${151 + shade},${173 + shade},${69 + shade})`;
                this.polygon(color, a.x - 1, a.y - 1, b.x + 1, b.y - 1, p.x + 1, p.y + 1, e.x - 1, e.y + 1);
            }
            previous = row;
        }
        this.ribbon(48, (z) => 1.6 * Math.sin((z - 26) * 0.23), 1.12, '#c7a969');
        this.ribbon(142, stream, 4.8, '#c6af71');
        this.ribbon(142, stream, 3.8, '#4bbac1');
        const haze = c.createLinearGradient(0, 0, 0, this.h);
        haze.addColorStop(0.18, '#fff3da13');
        haze.addColorStop(0.48, '#fff3da00');
        haze.addColorStop(1, '#ecb04325');
        c.fillStyle = haze;
        c.fillRect(0, 0, this.w, this.h);
    }
    /** Follow each bank with a continuous strip instead of snapping to ground cells. */
    private ribbon(end: number, center: (z: number) => number, width: number, color: string) {
        let last: Screen[] = [];
        for (let z = -end; z <= end; z += 0.75) {
            const x = center(z);
            const edge = (x: number) => this.point(x, Math.max(0, height(x, z)), z);
            const left = edge(x - width),
                right = edge(x + width);
            if (last.length && Math.max(left.depth, right.depth) < 85 && Math.min(left.depth, right.depth, last[0].depth, last[1].depth) > 0.08) {
                this.polygon(color, last[0].x, last[0].y, last[1].x, last[1].y, right.x, right.y, left.x, left.y);
                this.ctx.strokeStyle = color;
                this.ctx.lineWidth = 1;
                this.ctx.stroke();
            }
            last = [left, right];
        }
    }
    private grass(s: Valley) {
        const p = s.animals[0],
            wind = Math.sin(s.time * 1.6) * 0.05;
        const ix = Math.floor(p.x),
            iz = Math.floor(p.z);
        for (let x = ix - 26; x < ix + 26; x++)
            for (let z = iz - 26; z < iz + 26; z++) {
                const seed = (Math.imul(x, 73856093) ^ Math.imul(z, 19349663)) >>> 0;
                const rand = random(seed);
                for (let i = 0; i < 3; i++) {
                    const tx = x + rand(),
                        tz = z + rand(),
                        bank = Math.abs(tx - stream(tz));
                    const q = this.project(tx, Math.max(height(tx, tz), 0), tz);
                    if (!q || q.depth < 2) continue;
                    const u = q.scale * (0.095 + rand() * 0.14),
                        a = q.x,
                        b = q.y;
                    if (bank < 4.2) {
                        if (i === 0) this.oval(a, b, u, 0.6, '#a8f3ec');
                        continue;
                    }
                    if (Math.abs(tx - 1.6 * Math.sin((tz - 26) * 0.23)) < 0.89 && Math.abs(tz) < 48) continue;
                    const lean = (wind + 0.045 * Math.sin(tx)) * q.scale;
                    this.polygon(
                        i === 1 ? '#658933' : '#c0c83b',
                        a - u * 0.2,
                        b,
                        a - u * 0.76 + lean,
                        b - u * 0.88,
                        a + lean,
                        b - u * 0.34,
                        a + u * 0.44 + lean,
                        b - u,
                        a + u * 0.21,
                        b,
                    );
                    if (seed % 9 === 1) this.oval(a + lean, b - u, u * 0.18, u * 0.26, ['#fff9ce', '#feac2b', '#bf82ec'][i]);
                }
            }
    }
    private tree(p: Screen, item: (typeof props)[number]) {
        const { x, y } = p,
            r = item.size * p.scale,
            c = this.ctx;
        c.globalAlpha = Math.max(0.15, Math.min(1, 1.24 - p.depth / 91));
        this.oval(x - r * 0.09, y, r * 0.33, r * 0.049, '#172a2454');
        if (item.type === 'rock') {
            this.polygon(
                '#767976',
                x - r,
                y,
                x - r * 0.6,
                y - r * 0.61,
                x + r * 0.16,
                y - r * 0.81,
                x + r * 0.76,
                y - r * 0.49,
                x + r,
                y,
                x,
                y + r * 0.08,
            );
            this.polygon('#a3a197', x - r * 0.6, y - r * 0.61, x + r * 0.16, y - r * 0.81, x + r * 0.76, y - r * 0.49, x + r * 0.1, y - r * 0.33);
            this.polygon('#5c6363', x - r, y, x - r * 0.6, y - r * 0.61, x + r * 0.1, y - r * 0.33, x + r * 0.22, y);
        } else {
            this.polygon(
                item.type === 'pine' ? '#674837' : '#e5d7b6',
                x - 0.032 * r,
                y,
                x - 0.015 * r,
                y - r * 0.84,
                x + 0.014 * r,
                y - r * 0.84,
                x + 0.033 * r,
                y,
            );
            if (item.type === 'pine')
                for (let i = 0; i < 5; i++) {
                    const bottom = y - r * (0.2 + i * 0.14),
                        w = r * (0.25 - i * 0.036),
                        top = bottom - r * (0.38 - i * 0.029);
                    this.polygon(
                        ['#154638', '#1c5643', '#21664a', '#347755', '#518959'][i],
                        x - w,
                        bottom,
                        x,
                        top,
                        x + w,
                        bottom,
                        x + w * 0.4,
                        bottom - w * 0.12,
                        x,
                        bottom + w * 0.07,
                        x - w * 0.58,
                        bottom - w * 0.12,
                    );
                    this.polygon('#0d2f3c53', x - w, bottom, x, top, x - w * 0.12, bottom - w * 0.26, x + w * 0.09, bottom + w * 0.06);
                }
            else
                for (let i = 0; i < 6; i++) {
                    const a = x + Math.sin(i * 3.9) * 0.13 * r,
                        b = y - (0.48 + i * 0.082) * r,
                        k = r * (0.21 - i * 0.016);
                    this.polygon(
                        i < 2 ? '#d47a27' : i < 4 ? '#efaa24' : '#ffce46',
                        a - k,
                        b,
                        a - k * 0.74,
                        b - k,
                        a + 0.27 * k,
                        b - 1.3 * k,
                        a + k,
                        b - k * 0.36,
                        a + 0.78 * k,
                        b + 0.7 * k,
                        a - k * 0.34,
                        b + 0.86 * k,
                    );
                }
        }
        c.globalAlpha = 1;
    }
    /** Transform real bone vertices and depth-sort each animal's triangles for Canvas 2D. */
    private animal(s: Valley, index: number, p: Screen) {
        const animal = s.animals[index],
            c = this.ctx;
        const b = (this.beasts[index] ??= new Beast(animal));
        b.pose(animal, s.time, index ? 0 : s.howl);
        b.root.updateMatrixWorld(true);
        const dim = p.scale * (animal.kind === 'hare' ? 0.41 : 1);
        this.oval(p.x, p.y, dim * 0.82, dim * 0.21, '#29332066');
        const faces: Face[] = [];
        b.root.traverse((node) => {
            if (!(node instanceof Mesh)) return;
            const { position, color, normal } = node.geometry.attributes;
            const point = (j: number) => {
                const v = this.v.fromBufferAttribute(position, j).applyMatrix4(node.matrixWorld);
                return this.point(v.x, v.y, v.z);
            };
            for (let j = 0; j < position.count; j += 3) {
                const a = point(j),
                    b = point(j + 1),
                    d = point(j + 2);
                const cross = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
                if (Math.abs(cross) < 0.1 || Math.min(a.depth, b.depth, d.depth) < 0.15) continue;
                const n = this.v.fromBufferAttribute(normal, j).transformDirection(node.matrixWorld);
                const light = 0.63 + 0.83 * Math.max(0, n.dot(this.light) * (cross < 0 ? 1 : -1));
                const rgb = this.tint.fromBufferAttribute(color, j).multiplyScalar(light).add(node.material.emissive);
                faces.push({ a, b, c: d, depth: a.depth + b.depth + d.depth, color: rgb.getStyle() });
            }
        });
        faces.sort((a, b) => b.depth - a.depth);
        c.lineWidth = 0.55;
        c.lineJoin = 'round';
        for (const f of faces) {
            this.polygon(f.color, f.a.x, f.a.y, f.b.x, f.b.y, f.c.x, f.c.y);
            c.strokeStyle = f.color;
            c.stroke();
        }
    }
    draw(s: Valley) {
        this.camera(s);
        this.horizon(s);
        this.ground();
        this.grass(s);
        const objects: { depth: number; paint: () => void }[] = [];
        const player = s.animals[0];
        for (const t of props) {
            const p = this.point(t.x, height(t.x, t.z), t.z);
            const margin = t.size * p.scale * (t.type === 'rock' ? 1 : 0.32);
            if (p.depth < 1 || p.depth > 95 || p.x < -margin || p.x > this.w + margin) continue;
            if (p.depth < 7.5 && Math.abs(p.x - this.w * 0.5) < margin + 100) continue;
            objects.push({ depth: p.depth, paint: () => this.tree(p, t) });
        }
        camps.forEach((v, i) => {
            const q = this.project(v.x, height(v.x, v.z) + 2.35, v.z);
            if (!q) return;
            const r = q.scale * 0.42;
            objects.push({
                depth: q.depth,
                paint: () => this.polygon(colors[s.owner[i]], q.x - r, q.y, q.x, q.y - 1.6 * r, q.x + r, q.y, q.x, q.y + 1.6 * r),
            });
        });
        s.animals.forEach((a, i) => {
            if (a.rest || distance(a, player) > 42) return;
            const p = this.point(a.x, height(a.x, a.z), a.z);
            if (p.depth < 1.6 || p.x < -p.scale * 2 || p.x > this.w + p.scale * 2) return;
            objects.push({ depth: p.depth, paint: () => this.animal(s, i, p) });
        });
        objects.sort((a, b) => b.depth - a.depth).forEach((o) => o.paint());
    }
    destroy() {
        this.beasts = [];
        this.canvas.width = this.canvas.height = 1;
    }
}
