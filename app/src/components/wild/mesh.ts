import * as T from 'three';
export type V = [number, number, number];
const tint = new T.Color();
/** Build one flat-shaded mesh per moving bone or static patch. */
export class Batch {
    xyz: number[] = [];
    rgb: number[] = [];
    tri(a: V, b: V, c: V, color: number, light = 1) {
        this.xyz.push(...a, ...b, ...c);
        tint.setHex(color).multiplyScalar(light);
        for (let i = 0; i < 3; i++) this.rgb.push(tint.r, tint.g, tint.b);
    }
    /** A tapered limb, branch or horn between two points. */
    rod(a: V, b: V, r: number, end: number, color: number, sides = 6) {
        const axis = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
        const u = new T.Vector3(1, 0, 0);
        if (Math.abs(axis.x) > 0.9) u.set(0, 0, 1);
        u.cross(axis).normalize();
        const v = axis.clone().cross(u);
        const ring = (p: V, i: number, radius: number): V => {
            const t = (i * Math.PI * 2) / sides;
            return new T.Vector3(...p)
                .addScaledVector(u, radius * Math.cos(t))
                .addScaledVector(v, radius * Math.sin(t))
                .toArray();
        };
        for (let i = 0; i < sides; i++) {
            const a1 = ring(a, i, r),
                a2 = ring(a, i + 1, r),
                b1 = ring(b, i, end),
                b2 = ring(b, i + 1, end);
            this.tri(a1, a2, b1, color);
            this.tri(a2, a1, a, color);
            if (end) {
                this.tri(b1, a2, b2, color);
                this.tri(b1, b2, b, color);
            }
        }
    }
    /** Elliptical sections along the spine, with separate dorsal and ventral colours. */
    coat(rings: [number, number, number, number][], colors: number[], x = 0, sides = 10) {
        let last: V[] = [];
        for (const [z, y, w, h] of rings) {
            const ring: V[] = Array.from({ length: sides }, (_, i) => [
                x + w * Math.sin((i * 2 * Math.PI) / sides),
                y + h * Math.cos((i * 2 * Math.PI) / sides),
                z,
            ]);
            if (last.length)
                for (let i = 0; i < sides; i++) {
                    const j = (i + 1) % sides,
                        color = colors[Math.min(i, sides - 1 - i, colors.length - 1)];
                    this.tri(last[i], ring[i], ring[j], color);
                    this.tri(last[i], ring[j], last[j], color, 0.94);
                }
            last = ring;
        }
    }
    oval(x: number, y: number, z: number, w: number, h: number, d: number, color: number, sides = 7) {
        this.coat(
            [
                [-1, 0],
                [-0.54, 0.85],
                [0.25, 1],
                [0.8, 0.61],
                [1, 0],
            ].map(([k, s]) => [z + d * k, y, w * s, h * s]),
            [color],
            x,
            sides,
        );
    }
    geometry() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
        g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3));
        g.computeVertexNormals();
        return g;
    }
    add(parent: T.Object3D, material: T.Material) {
        const mesh = new T.Mesh(this.geometry(), material);
        parent.add(mesh);
        return mesh;
    }
}
