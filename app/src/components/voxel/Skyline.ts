import * as T from 'three';
import { parallaxOffset } from '../parallax';
const white = new T.Color(0xffffff);

/** Distant, unplayable stacks of rock above the clouds. Each cluster keeps its
 * own profile for the whole turn. All blocks share one instanced draw call. */
export class Skyline {
    private mesh: T.InstancedMesh<T.BoxGeometry, T.MeshBasicMaterial>;
    private stacks: { anchor: T.Vector3; blocks: T.Matrix4[]; factor: number }[] = [];
    private centre = new T.Vector3();
    private offset = new T.Vector3();
    private shift = new T.Matrix4();
    private world = new T.Matrix4();

    constructor(scene: T.Scene) {
        let seed = 7757;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        const colors: T.Color[] = [];
        for (let i = 0; i < 27; i++) {
            const a = (i + rand() * .45) * Math.PI * 2 / 27;
            const far = i % 2 === 0;
            const radius = (far ? 138 : 96) + 10 * rand();
            const anchor = new T.Vector3(radius * Math.sin(a), 2 + rand() * 25, -radius * Math.cos(a));
            const blocks: T.Matrix4[] = [];
            const block = (x: number, y: number, w: number, h: number, color: number) => {
                const transform = new T.Matrix4().makeScale(w, h, w);
                transform.setPosition(x, y, 0).premultiply(new T.Matrix4().makeRotationY(-a));
                blocks.push(transform);
                colors.push(new T.Color(color).lerp(new T.Color(0xc6e8ff), far ? .74 : .32));
            };
            const span = 2 + Math.floor(3 * rand());
            for (let j = -span; j <= span; j++) {
                const x = j * 2.8, y = Math.floor(rand() * 3);
                const depth = 2 + Math.floor(rand() * 4 + (span - Math.abs(j)) * 2.5);
                block(x, y - depth / 2, 2.81, depth, 0x556290);
                block(x, y + .5, 2.84, 1, 0x61b894);
                if (rand() < .32) {
                    const h = 2 + Math.floor(rand() * 5);
                    block(x, y + 1 + h / 2, 1.8, h, 0x485a79);
                    block(x, y + 1 + h, 3.2, 3, 0x216c80);
                }
            }
            this.stacks.push({ anchor, blocks, factor: far ? .34 : .16 });
        }
        this.mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial({ fog: false }), colors.length);
        colors.forEach((color, i) => this.mesh.setColorAt(i, color));
        this.mesh.frustumCulled = false;
        scene.add(this.mesh);
    }

    update(camera: T.PerspectiveCamera, sky: T.Color) {
        this.mesh.material.color.copy(sky).lerp(white, .38);
        let index = 0;
        for (const { anchor, blocks, factor } of this.stacks) {
            // Centre the outer ring loosely on the camera to keep the nearest
            // scenery outside the buildable grid throughout the crossing.
            const centre = this.centre.set(camera.position.x * .74, 0, camera.position.z * .74).add(anchor);
            const delta = parallaxOffset(camera, centre, factor, this.offset);
            this.shift.makeTranslation(centre.add(delta));
            for (const block of blocks) this.mesh.setMatrixAt(index++, this.world.multiplyMatrices(this.shift, block));
        }
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}
