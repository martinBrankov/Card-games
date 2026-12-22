import { Horizon } from './Horizon';
import * as T from 'three';
import type { AdventureModels } from './AdventureModels';
import { seaSurface } from './SeaSurface';
import { clamp, land, roadDistance, type Mode, type State } from './world';

const root = './asset-packs/adventures/art/';
const soil: Partial<Record<Mode, string>> = {
    dragon: 'meadow', kingdom: 'meadow', dino: 'moss', island: 'sand', west: 'dust',
    lion: 'dry', city: 'road', shark: 'reef', jeep: 'trail',
};
const plants: Partial<Record<Mode, string>> = {
    eagle: 'pine', dragon: 'pine', kingdom: 'pine', island: 'palm', dino: 'palm',
    lion: 'acacia', west: 'cactus', jeep: 'cactus',
};
const mist: Partial<Record<Mode, number>> = {
    lion: 0xffc567, west: 0xffc988, jeep: 0xffcc98, city: 0xb36289,
    dragon: 0x66998b, shark: 0x066c97, dino: 0x91cba1, space: 0x271659,
};

/** Distant art turns with the camera. The traversable surface follows the mission height field. */
export class Landscape {
    private dead = false;
    private edges?: T.Texture;
    private granite?: T.Texture;
    private horizon: Horizon;
    private sea?: ReturnType<typeof seaSurface>;
    private trees: T.InstancedMesh[] = [];
    private belt: T.InstancedMesh[] = [];
    private sites: T.Matrix4[] = [];
    private shoals: {
        mesh: T.Mesh;
        centre: T.Vector3;
        parallax: number;
        pines: { local: T.Matrix4; world: T.Matrix4 }[];
    }[] = [];
    private sun: T.DirectionalLight;
    private floor?: T.MeshLambertMaterial;
    private seed = 437;
    private dust?: T.Points<T.BufferGeometry, T.PointsMaterial>;
    private random() {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    }
    constructor(
        private scene: T.Scene, private models: AdventureModels, private mode: Mode,
        private invalidate: () => void,
    ) {
        const m = mode, fog = mist[m] ?? 0xadd9ed;
        scene.background = new T.Color(fog);
        const density: Partial<Record<Mode, number>> = { space: 0.004, eagle: 0.004, shark: 0.024, dragon: 0.006 };
        scene.fog = new T.FogExp2(fog, density[m] ?? 0.012);
        const dusk = m === 'city' || m === 'lion';
        this.sun = new T.DirectionalLight(m === 'shark' ? 0xaaffff : dusk ? 0xffbf89 : 0xffedd0, 2.26);
        this.sun.castShadow = !!soil[m];
        this.sun.shadow.mapSize.set(1024, 1024);
        Object.assign(this.sun.shadow.camera, { left: -18, right: 18, bottom: -18, top: 18, near: 1, far: 85 });
        this.sun.shadow.camera.updateProjectionMatrix();
        this.sun.shadow.bias = -0.00035;
        this.sun.shadow.normalBias = 0.055;
        const rim = new T.DirectionalLight(m === 'space' ? 0x57caff : dusk ? 0xff9657 : 0xffe6b0, 1.15);
        rim.position.set(-5, 2, -8);
        scene.add(new T.HemisphereLight(m === 'city' ? 0xc2baff : 0xfffaff, 0xb4abcd, 1.72), this.sun, this.sun.target, rim);
        this.horizon = new Horizon(scene, m, invalidate);
        if (soil[m]) this.ground(soil[m]);
        if (m === 'eagle' || m === 'island' || m === 'pirate') {
            this.sea = seaSurface(m === 'island' ? [[0, 0, 57]] : m === 'eagle' ? [] : undefined);
            // No vessel in these scenes. Move the wake outside the playable area.
            this.sea.uniforms.hull.value.set(500, 500, 0);
            scene.add(this.sea.mesh);
        }
        this.undergrowth();
        if (m === 'eagle') this.islets();
        else if (plants[m]) this.scatter();
        if (m === 'space' || m === 'shark' || m === 'city') this.particles();
    }
    private texture(url: string, use: (map: T.Texture) => void) {
        new T.TextureLoader().load(url, map => {
            if (this.dead) return map.dispose();
            map.colorSpace = T.SRGBColorSpace;
            map.wrapS = map.wrapT = T.MirroredRepeatWrapping;
            use(map);
            this.invalidate();
        });
    }
    private ground(name: string) {
        const m = this.mode;
        const geo = new T.PlaneGeometry(230, 230, 184, 184).rotateX(-Math.PI / 2);
        const pos = geo.attributes.position, uv = geo.attributes.uv, colors = [];
        const expand = (v: number) => v + Math.sign(v) * Math.max(0, Math.abs(v) - 72) ** 2 * 0.047;
        const tile = m === 'shark' ? 14 : m === 'lion' ? 5 : 8;
        for (let i = 0; i < pos.count; i++) {
            // Stretch only the outer rows beyond the playable area, keeping the
            // original vertex density by the player and on the rally track.
            const x = expand(pos.getX(i)), z = expand(pos.getZ(i));
            pos.setX(i, x);
            pos.setZ(i, z);
            pos.setY(i, land(m, x, z));
            uv.setXY(i, (x + 0.48 * Math.sin(z * 0.65)) / tile, (z + 0.41 * Math.cos(x * 0.53)) / tile);
            const variation = 0.88 + 0.1 * Math.sin(x * 0.45 + z * 0.15) + 0.13 * this.random();
            const shade = m === 'jeep' ? new T.Color(0xad6545).lerp(new T.Color(0xfff4db), clamp(5 - roadDistance(x, z), 0, 1))
                : m === 'lion' && Math.hypot(x + 22, z + 32) < 7 ? new T.Color(0x43cfff) : new T.Color(0xffffff);
            colors.push(...shade.multiplyScalar(variation).toArray());
        }
        geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        const mat = this.floor = new T.MeshLambertMaterial({ vertexColors: true, transparent: true });
        mat.onBeforeCompile = shader => {
            if (m === 'dragon') shader.defines = { ...shader.defines, HIGH_VALLEY: 1 };
            shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
                // Keep the land under the mountains even when looking down from altitude.
                float reach = smoothstep(3., 13., cameraPosition.y);
                vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
                float fade = smoothstep(49. + 33. * reach, 84. + 47. * reach, length(vViewPosition));
                #ifdef HIGH_VALLEY
                    fade = smoothstep(135., 200., length(world.xz));
                #endif
                diffuseColor.a *= 1. - fade;
                #include <opaque_fragment>
            `);
        };
        const mesh = new T.Mesh(geo, mat);
        mesh.renderOrder = -2;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.texture(root + name + '.webp', map => {
            map.anisotropy = 4;
            mat.map = map;
            mat.needsUpdate = true;
        });
    }
    /** Separate irregular shoals, well beyond the flight boundary. Their
     * submerged slopes meet the animated water, with no second painted lake. */
    private islets() {
        const material = new T.MeshLambertMaterial({ vertexColors: true });
        this.texture(root + 'trail.webp', map => {
            this.granite = map;
            material.map = map;
            material.needsUpdate = true;
        });
        const obj = new T.Object3D();
        // bearing, radius, width, length, summit and number of pines
        for (const [a, r, w, l, h, count] of [
            [-0.28, 83, 34, 20, 4.8, 16], [0.23, 125, 29, 15, 3.1, 7],
            [0.66, 91, 19, 10, 2.2, 3], [1.12, 139, 43, 26, 6.3, 21],
            [1.47, 98, 12, 8, 1.4, 0], [1.81, 81, 24, 13, 3.8, 6],
            [1.95, 126, 28, 17, 4.7, 9], [2.48, 96, 17, 11, 1.8, 2],
            [2.91, 145, 52, 33, 6.8, 24], [-2.86, 87, 30, 18, 3.6, 12],
            [-2.42, 116, 22, 16, 5.4, 6], [-1.91, 139, 31, 14, 2.3, 10],
            [-1.76, 89, 19, 12, 2.1, 0], [-1.21, 107, 41, 22, 4.3, 17],
            [-0.73, 91, 17, 10, 1.7, 3],
        ]) {
            const geo = new T.PlaneGeometry(w, l, 40, 24).rotateX(-Math.PI / 2);
            const pos = geo.attributes.position, uv = geo.attributes.uv, colors = [];
            const level = (x: number, z: number) => h * (0.78 - 4 * ((x/w)**2 + (z/l)**2)
                + 0.17 * Math.sin(x * 0.65 + r) * Math.cos(z) + 0.09 * Math.cos(1.7 * x - z * 0.4));
            for (let i = 0; i < pos.count; i++) {
                const x = pos.getX(i), z = pos.getZ(i), y = level(x, z);
                pos.setY(i, y);
                uv.setXY(i, x / 7, z / 7);
                const rock = new T.Color(0x93c6f7), moss = new T.Color(0x72c044);
                colors.push(...rock.lerp(moss, T.MathUtils.smoothstep(y / h, .2, .65)).toArray());
            }
            geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
            geo.computeVertexNormals();
            const island = new T.Mesh(geo, material);
            island.position.set(r * Math.sin(a), 0, -r * Math.cos(a));
            island.rotation.y = -a;
            this.scene.add(island);
            const pines = [];
            for (let i = 0; i < count; i++) {
                const x = (this.random() - .5) * w * .65, z = (this.random() - .5) * l * .42;
                obj.position.set(x, level(x, z) - .35, z);
                obj.rotation.y = this.random() * Math.PI * 2;
                obj.scale.setScalar(.38 + .93 * this.random());
                obj.updateMatrix();
                const world = new T.Matrix4();
                pines.push({ local: obj.matrix.clone(), world });
                this.sites.push(world);
            }
            this.shoals.push({
                mesh: island, centre: island.position.clone(), pines,
                parallax: T.MathUtils.lerp(-0.15, 0.14, T.MathUtils.smoothstep(r, 85, 125)),
            });
        }
    }
    /** Shift each whole wooded islet along the screen's horizontal axis.
     * Reproject from its fixed centre so reversing a swipe retraces it exactly. */
    private projectShoals(camera: T.PerspectiveCamera) {
        const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
        for (const { mesh, centre, parallax, pines } of this.shoals) {
            const lateral = right.dot(centre) - right.dot(camera.position);
            mesh.position.copy(centre).addScaledVector(right, -lateral * parallax);
            mesh.updateMatrix();
            for (const pine of pines) pine.world.multiplyMatrices(mesh.matrix, pine.local);
        }
    }
    /** Scatter once. Keep the start corridor, the rally track and the island shore clear. */
    private scatter() {
        const m = this.mode, obj = new T.Object3D();
        const plant = (x: number, z: number, scale: number) => {
            obj.position.set(x, land(m, x, z) - 0.08, z);
            obj.rotation.y = this.random() * Math.PI * 2;
            obj.scale.setScalar(scale);
            obj.updateMatrix();
            this.sites.push(obj.matrix.clone());
        };
        for (let i = 0; i < (m === 'dragon' || m === 'dino' ? 280 : 150); i++) {
            const x = this.random() * 134 - 67, z = this.random() * 134 - 67;
            if (Math.abs(x) < 7 && z > -12 || m === 'jeep' && roadDistance(x, z) < 7) continue;
            if (m === 'island' && Math.hypot(x, z) > 52) continue;
            plant(x, z, 0.55 + this.random() * 0.72);
        }
        plant(-5.3, 21, 0.94);
        plant(6.0, 17, 0.92);
    }
    /** Draw visible vegetation with one hardware batch per source primitive. */
    private vegetation(camera: T.PerspectiveCamera, s: State) {
        const id = plants[this.mode];
        if (!id) return;
        if (!this.trees.length) {
            const source = this.models.scenery(id);
            if (!source) return;
            for (const part of source.children) {
                if (!(part instanceof T.Mesh)) continue;
                const batch = new T.InstancedMesh(part.geometry, part.material, this.sites.length);
                batch.frustumCulled = false;
                batch.castShadow = true;
                this.trees.push(batch);
                this.scene.add(batch);
            }
        }
        const { x, z } = camera.position, dx = s.x - x, dz = s.z - z;
        const len = Math.max(0.001, Math.hypot(dx, dz));
        let count = 0;
        for (const matrix of this.sites) {
            const a = matrix.elements[12] - x, b = matrix.elements[14] - z;
            const along = (a * dx + b * dz) / len, cross = Math.abs(a * dz - b * dx) / len;
            if (along < -4 || along > (this.mode === 'eagle' ? 230 : 62) || cross > 9 + along * camera.aspect ||
                (along < len + 2 && cross < 3.2) || (along < len + 9 && cross < 1.25)) continue;
            for (const batch of this.trees) batch.setMatrixAt(count, matrix);
            count++;
        }
        for (const batch of this.trees) {
            batch.count = count;
            batch.instanceMatrix.needsUpdate = true;
        }
    }
    /** Alpha-tested ground cover shares an atlas and a draw call, including both reef species. */
    private undergrowth() {
        const m = this.mode;
        const species: Partial<Record<Mode, number[]>> = {
            lion: [0, 0, 0, 1], west: [1, 0, 6], jeep: [6, 1], city: [7],
            dino: [3], island: [3], shark: [4, 5], kingdom: [2], dragon: [2],
        };
        const tiles = species[m];
        if (!tiles) return;
        const vertices: number[] = [], uvs: number[] = [], indices: number[] = [];
        const tuft = (x: number, z: number, height: number) => {
            const index = tiles[Math.floor(this.random() * tiles.length)];
            const u = (index % 4) / 4, v = index < 4 ? 0.5 : 0;
            const y = land(m, x, z) - height * (index === 6 || index === 7 ? 0.14 : 0.08);
            const theta = this.random() * Math.PI;
            for (const angle of [theta, theta + Math.PI / 2]) {
                const dx = Math.cos(angle) * height * 0.63, dz = Math.sin(angle) * height * 0.63;
                const start = vertices.length / 3;
                vertices.push(x - dx, y, z - dz, x + dx, y, z + dz, x + dx, y + height, z + dz, x - dx, y + height, z - dz);
                uvs.push(u + .006, v + .012, u + .244, v + .012, u + .244, v + .488, u + .006, v + .488);
                indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
            }
        };
        const size = m === 'shark' ? 2.45 : m === 'city' || m === 'dino' || m === 'island' ? 1.12 : m === 'kingdom' || m === 'dragon' ? 0.42 : 0.68;
        for (let i = 0; i < (m === 'city' ? 310 : m === 'shark' ? 740 : 2000); i++) {
            const x = this.random() * 130 - 65, z = this.random() * 130 - 65;
            if (Math.abs(x) < 3.5 && z > 0 || m === 'jeep' && roadDistance(x, z) < 4 || m === 'island' && Math.hypot(x, z) > 52) continue;
            tuft(x, z, size * (0.32 + this.random() * 0.92));
        }
        if (m !== 'jeep') {
            for (let i = 0; i < 50; i++) {
                const z = 39 - this.random() * 27;
                const x = (i % 2 ? -1 : 1) * (1.9 + (39 - z) * 0.1 + this.random() * 2.1);
                tuft(x, z, size * (0.6 + this.random() * 0.7));
            }
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        const mat = new T.MeshBasicMaterial({ side: T.DoubleSide, alphaTest: 0.54, color: m === 'city' ? 0x9875a2 : 0xffffff });
        const mesh = new T.Mesh(geo, mat);
        mesh.visible = false;
        this.scene.add(mesh);
        this.texture(root + 'edges.webp', map => {
            this.edges = map;
            mat.map = map;
            mat.needsUpdate = true;
            mesh.visible = true;
        });
    }
    /** Two belts, beyond the flight boundary. They never enter collision tests. */
    private asteroids() {
        if (this.belt.length) return;
        const rock = this.models.scenery('asteroid');
        if (!rock) return;
        const n = 64;
        for (const mesh of rock.children) {
            if (!(mesh instanceof T.Mesh)) continue;
            const batch = new T.InstancedMesh(mesh.geometry, mesh.material, n);
            this.belt.push(batch);
            this.scene.add(batch);
        }
        const obj = new T.Object3D();
        for (let i = 0; i < n; i++) {
            const angle = i * 2.4 + this.random() * 0.1;
            const radius = (i % 2 ? 99 : 151) + this.random() * 10;
            const y = Math.sin(angle * 2.2) * 16 + (i % 2 ? 13 : -18) + this.random() * 10;
            obj.position.set(Math.sin(angle) * radius, y, -Math.cos(angle) * radius);
            obj.rotation.set(i, angle, i * 0.8);
            obj.scale.setScalar(0.26 + this.random() * 0.72);
            obj.updateMatrix();
            for (const batch of this.belt) batch.setMatrixAt(i, obj.matrix);
        }
    }
    private particles() {
        const vertices = [];
        for (let i = 0; i < 1800; i++) vertices.push(this.random() * 150 - 75, this.random() * 60 - 25, this.random() * 150 - 75);
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
        this.dust = new T.Points(geo, new T.PointsMaterial({
            color: this.mode === 'city' ? 0xffbe72 : 0xcdffff, size: 0.094,
            transparent: true, opacity: 0.72, depthWrite: false, blending: T.AdditiveBlending,
        }));
        this.scene.add(this.dust);
    }
    update(s: State, camera: T.PerspectiveCamera) {
        const { x, z, time, mode } = s;
        this.sun.position.set(x + 19, 26, z + 9);
        this.sun.target.position.set(x, 0, z);
        if (this.sea) {
            this.sea.uniforms.t.value = time;
            this.sea.mesh.position.set(x, mode === 'island' ? -0.23 : 0, z);
        }
        if (this.floor && mode === 'island') this.floor.color.setRGB(1, 1 - time * 0.0034, 1 - time * 0.0055);
        if (this.dust) this.dust.position.y = Math.sin(time * 0.36) * 1.2;
        if (mode === 'space') this.asteroids();
        if (mode === 'eagle') this.projectShoals(camera);
        this.vegetation(camera, s);
    }
    destroy() {
        this.dead = true;
        this.sun.shadow.dispose();
        this.floor?.map?.dispose();
        this.horizon.destroy();
        this.edges?.dispose();
        this.granite?.dispose();
        this.dust?.geometry.dispose();
        this.dust?.material.dispose();
        this.trees.forEach(batch => batch.dispose());
        this.belt.forEach(batch => batch.dispose());
    }
}
