import * as T from 'three';

// Rings in texture pixels, from crown to collar. Depth is measured from the neck axis.
type Ring = [height: number, left: number, right: number, depth: number];
const skull: Ring[] = [
    [0, 555, 710, 64],
    [52, 506, 740, 123],
    [108, 456, 787, 168],
    [185, 427, 807, 191],
    [256, 422, 810, 179],
    [326, 422, 797, 182],
    [392, 426, 772, 157],
    [438, 435, 752, 152],
    [457, 464, 751, 128],
    [535, 473, 759, 117],
];
const cuirass: Ring[] = [
    [566, 468, 765, 147],
    [591, 361, 896, 184],
    [621, 209, 995, 201],
    [698, 181, 1032, 220],
    [807, 102, 1128, 246],
    [985, 20, 1214, 264],
    [1083, 49, 1191, 245],
    [1254, 51, 1215, 230],
];
const gauntlet: Ring[] = [
    [0, 389, 610, 42],
    [190, 196, 660, 98],
    [385, 188, 690, 120],
    [644, 337, 655, 103],
    [943, 323, 708, 148],
    [1312, 244, 772, 201],
    [1596, 130, 770, 250],
    [1774, 150, 756, 199],
];
const bump = (x: number, y: number) => Math.exp(-x * x - y * y);
function facialDepth(x: number, y: number) {
    const nose = 33 * bump((x - 580) / 22, (y - 299) / 48) + 19 * bump((x - 579) / 26, (y - 315) / 14);
    const cheeks = 12 * (bump((x - 524) / 40, (y - 298) / 29) + bump((x - 656) / 46, (y - 298) / 31));
    const sockets = 10 * (bump((x - 530) / 27, (y - 252) / 14) + bump((x - 631) / 30, (y - 252) / 14));
    return nose + cheeks - sockets + 14 * bump((x - 587) / 43, (y - 365) / 20) + 18 * bump((x - 590) / 53, (y - 425) / 22);
}

// Closed cross sections form the back and front of each rigid body part. Atlas coordinates
// stay fixed to the anatomy while the joints turn in three dimensions.
function volume(rings: Ring[], originX: number, originY: number) {
    const geo = new T.BufferGeometry(),
        positions: number[] = [],
        uv: number[] = [],
        indices: number[] = [];
    const sides = 96,
        rows = 112,
        arm = rings === gauntlet;
    for (let i = 0; i <= rows; i++) {
        const y = T.MathUtils.lerp(rings[0][0], rings[rings.length - 1][0], i / rows);
        const j = rings.findIndex((r, k) => k > 0 && r[0] >= y);
        const a = rings[j - 1],
            b = rings[j];
        const at = (k: number) => T.MathUtils.lerp(a[k], b[k], (y - a[0]) / (b[0] - a[0]));
        const center = (at(1) + at(2)) / 2,
            radius = (at(2) - at(1)) / 2;
        for (let l = 0; l < sides; l++) {
            const angle = (2 * Math.PI * l) / sides,
                front = Math.cos(angle);
            const x = center + radius * Math.sin(angle);
            let z = at(3) * front;
            if (front > 0) {
                if (rings === skull) z += facialDepth(x, y);
                if (rings === cuirass) {
                    const lateral = Math.abs(x - 620);
                    z += 70 * bump((lateral - 413) / 115, (y - 810) / 192) - 52 * bump((lateral - 299) / 49, (y - 982) / 212);
                    z += 17 * bump((lateral - 161) / 32, (y - 823) / 196);
                }
                if (arm) z += 49 * bump((y - 438) / 129, (x - 529) / 84);
            }
            if (arm) {
                positions.push(y - originX, originY - x, z);
                uv.push(y / 1774, 1 - x / 887);
            } else {
                positions.push(x - originX, originY - y, z);
                uv.push(x / 1254, 1 - y / 1254);
            }
            // End the upper sleeve at its rounded elbow seam. The moving bracer overlaps it.
            if (rings === cuirass && x < 320 && y > 1190 - 0.003 * (x - 197) ** 2) continue;
            if (i < rows) {
                const p = i * sides + l,
                    q = i * sides + ((l + 1) % sides);
                if (arm) indices.push(p, q, p + sides, q, q + sides, p + sides);
                else indices.push(p, p + sides, q, q, p + sides, q + sides);
            }
        }
    }
    geo.setIndex(indices);
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return geo;
}
function material(source: CanvasImageSource, width: number, height: number) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(source, 0, 0, width, height);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return new T.MeshStandardMaterial({
        map,
        alphaTest: 0.32,
        roughness: 0.84,
        emissiveMap: map,
        emissive: 0xffffff,
        emissiveIntensity: 0.48,
    });
}
/** The full-body preview supplies its own hair and nape instead of mirroring the face on the back. */
export function samuraiFace(warrior: CanvasImageSource) {
    const geometry = volume(skull, 615, 488);
    const indices = geometry.getIndex()!,
        pos = geometry.getAttribute('position'),
        front: number[] = [];
    for (let i = 0; i < indices.count; i += 3) {
        if (pos.getZ(indices.getX(i)) >= 0 && pos.getY(indices.getX(i)) < 435)
            front.push(indices.getX(i), indices.getX(i + 1), indices.getX(i + 2));
    }
    geometry.setIndex(front);
    return new T.Mesh(geometry, material(warrior, 1254, 1254));
}

export class SamuraiModel {
    private gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    private scene = new T.Scene();
    private camera = new T.OrthographicCamera(-1220, 650, 1220, 0, 1, 4800);
    private body = new T.Group();
    private head = new T.Group();
    private elbow = new T.Group();
    private palm = new T.Object3D();
    private rim = new T.DirectionalLight(0xffcc89, 1.42);
    private pulse = new T.PointLight(0xffbd60, 0, 800);
    private meshes: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[] = [];
    get canvas() {
        return this.gl.domElement;
    }
    get hand() {
        return this.palm.getWorldPosition(new T.Vector3());
    }
    constructor(warrior: CanvasImageSource, hand: CanvasImageSource) {
        this.gl.setSize(935, 610, false);
        this.camera.position.z = 2200;
        const cloth = material(warrior, 1254, 1254);
        const armor = new T.Mesh(volume(cuirass, 615, 1254), cloth);
        const face = new T.Mesh(volume(skull, 615, 488), cloth);
        const arm = new T.Mesh(volume(gauntlet, 1570, 489), material(hand, 1774, 887));
        arm.scale.setScalar(0.405);
        this.meshes.push(armor, face, arm);
        this.body.add(armor, this.head, this.elbow);
        this.head.add(face);
        this.head.position.set(0, 674, 57);
        this.elbow.add(arm, this.palm);
        this.palm.position.set(-473, 54, 72);
        this.palm.add(this.pulse);
        this.pulse.position.set(0, 61, 83);
        this.rim.position.set(-6, 4, 2);
        this.scene.add(this.body, this.rim, new T.HemisphereLight(0xfff3e7, 0xb7c4e6, 1.68));
    }
    draw(t: number, gesture: number, moon: boolean) {
        const breath = Math.sin(t * 1.72),
            reach = gesture * gesture * (3 - 2 * gesture);
        this.body.position.y = breath * 5 - 15;
        this.body.rotation.set(0.012 * breath, -0.016 + 0.018 * Math.sin(0.82 * t) - 0.058 * reach, 0.012 * reach);
        this.head.rotation.set(
            0.026 + 0.017 * Math.sin(1.72 * t - 0.6) + 0.072 * gesture,
            -0.037 + 0.041 * Math.sin(0.93 * t) - 0.115 * reach,
            0.017 * Math.cos(0.83 * t) - 0.038 * reach,
        );
        this.elbow.position.set(-417 - 14 * reach, 120 + 21 * reach, 155 + 40 * reach);
        this.elbow.rotation.set(0.05, 0.13 + 0.27 * reach, 1.39 - 1.97 * reach);
        this.pulse.color.setHex(moon ? 0x59deff : 0xffae41);
        this.pulse.intensity = reach * 84000;
        this.rim.color.setHex(moon ? 0x7adfff : 0xffcb88);
        this.gl.render(this.scene, this.camera);
    }
    destroy() {
        const materials = new Set(this.meshes.map((m) => m.material));
        this.meshes.forEach((m) => m.geometry.dispose());
        materials.forEach((m) => {
            m.map?.dispose();
            m.dispose();
        });
        this.gl.dispose();
        this.gl.forceContextLoss();
    }
}
