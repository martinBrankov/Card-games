import * as T from 'three';

/** A ribbed leaf canopy, bamboo frame and grip, in the rabbit's local coordinates. */
export function rabbitGlider() {
    const wing = new T.Group();
    wing.name = 'LeafGlider';
    const rod = (a: number[], b: number[], r: number, colour: number) => {
        const from = new T.Vector3(...a), to = new T.Vector3(...b);
        const mesh = new T.Mesh(new T.CylinderGeometry(r, r, from.distanceTo(to), 10), new T.MeshStandardMaterial({ color: colour }));
        mesh.position.lerpVectors(from, to, 0.5);
        mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.sub(from).normalize());
        wing.add(mesh);
    };
    const nose = [0, 1.14, 1.35], tail = [0, 1.44, -1.83];
    rod(tail, nose, 0.042, 0x82511b);
    rod([-0.54, 0, 0], [0.54, 0, 0], 0.045, 0x844716);
    for (const sign of [-1, 1]) {
        const end = [sign * 0.48, 0, 0];
        rod(end, [0, 1.29, 0], 0.024, 0xd89038);
        rod(end, [sign * 0.56, 0, 0], 0.069, 0xffc241);
        const edge = (i: number) => [sign * i * 0.43, 1.44 - i * i * 0.018, -1.83 + 0.125 * i];
        for (let i = 0; i < 5; i++) {
            const a = edge(i), b = edge(i + 1);
            const mid = a.map((n, k) => (n + b[k]) / 2);
            mid[1] += 0.12;
            mid[2] -= 0.15;
            const face = new T.BufferGeometry();
            face.setAttribute('position', new T.Float32BufferAttribute([...nose, ...a, ...mid, ...nose, ...mid, ...b], 3));
            face.computeVertexNormals();
            wing.add(new T.Mesh(face, new T.MeshStandardMaterial({
                color: [0x659927, 0x9aca31, 0xb9db31, 0xffb521, 0xe87a13][i], side: T.DoubleSide,
            })));
            rod(nose, b, i === 4 ? 0.047 : 0.019, i === 4 ? 0x854217 : 0xffcf56);
            if (i === 4) {
                for (const t of [0.09, 0.34, 0.6, 0.88]) {
                    const along = (u: number) => b.map((n, k) => nose[k] + (n - nose[k]) * u);
                    rod(along(t), along(t + 0.022), 0.063, 0xffc762);
                }
            }
            rod(a, mid, 0.017, 0x5b3914);
            rod(mid, b, 0.017, 0x5b3914);
        }
    }
    wing.visible = false;
    return wing;
}
