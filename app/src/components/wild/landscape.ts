import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { Batch, type V } from './mesh';
import { clamp, forest, height, nearby, props, random, stream } from './valley';

function sky(scene: T.Scene) {
    const dome = new T.Mesh(
        new T.SphereGeometry(380, 36, 24),
        new T.ShaderMaterial({
            side: T.BackSide,
            depthWrite: false,
            vertexShader: `
            varying vec3 ray;
            void main(){
                ray=position;
                gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
            }`,
            fragmentShader: `
            varying vec3 ray;
            void main(){
                vec3 r=normalize(ray);
                float y=clamp(r.y,0.,1.);
                float sun=length(r-normalize(vec3(.122,.304,-1.)));
                vec3 sky=mix(vec3(1.,.79,.49),vec3(.065,.42,.78),smoothstep(.0,.48,y));
                sky=mix(sky,vec3(.055,.242,.55),smoothstep(.43,1.,y));
                sky+=vec3(.63,.39,.17)*exp(-sun*5.2);
                sky+=vec3(.34,.32,.27)*exp(-sun*19.);
                sky+=vec3(1.)*(1.-smoothstep(.044,.045,sun));
                gl_FragColor=vec4(sky,1.);
                #include <colorspace_fragment>
            }`,
        }),
    );
    dome.frustumCulled = false;
    dome.renderOrder = -2;
    scene.add(dome);
}
/** Layered distant ridges and a snow line broken by rocky spurs. */
function peaks(scene: T.Scene) {
    const rand = random(72);
    for (let n = 0; n < 2; n++) {
        const batch = new Batch();
        for (let i = 0; i < 46; i++) {
            const t = ((i + rand() * 0.45) * Math.PI) / 23,
                r = 185 - n * 32 + rand() * 22;
            const x = r * Math.sin(t),
                z = -r * Math.cos(t);
            const h = n ? 10 + rand() * 18 : 28 + rand() * 35;
            const top: V = [x, h, z];
            const base: V[] = [],
                ridge: V[] = [],
                snow: V[] = [];
            for (let k = 0; k < 11; k++) {
                const a = (k * 2 * Math.PI) / 11,
                    w = 24 + rand() * 29,
                    l = 0.11 + rand() * 0.32;
                const dx = w * Math.cos(a),
                    dz = w * Math.sin(a);
                base.push([x + dx, -7, z + dz]);
                ridge.push([x + 0.53 * dx - 4, h * (0.31 + rand() * 0.18), z + dz * 0.59]);
                snow.push([x + dx * l, h * (1 - l), z + dz * l]);
            }
            for (let k = 0; k < 11; k++) {
                const j = (k + 1) % 11;
                const light = 0.62 + 0.38 * Math.cos((k * 2 * Math.PI) / 11 + 1);
                const rock = n ? 0x4c8381 : 0x7890a0;
                batch.tri(top, snow[k], snow[j], h > 37 ? 0xfff8ec : rock, 0.38 + light * 0.83);
                batch.tri(ridge[k], snow[k], snow[j], rock, light);
                batch.tri(ridge[k], ridge[j], snow[j], rock, light * 0.77);
                batch.tri(ridge[k], ridge[j], base[j], rock, light * 0.69);
                batch.tri(base[k], ridge[k], base[j], rock, light * 0.54);
            }
        }
        const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false });
        const mesh = batch.add(scene, m);
        const cols = mesh.geometry.getAttribute('color');
        const col = new T.Color(),
            mist = new T.Color(n ? 0x91bbb0 : 0xc2d6d2);
        for (let j = 0; j < cols.count; j++) {
            col.fromBufferAttribute(cols, j).lerp(mist, clamp(0.65 - mesh.geometry.getAttribute('position').getY(j) * 0.007, 0.14, 0.64));
            cols.setXYZ(j, col.r, col.g, col.b);
        }
    }
    const clouds = new Batch();
    for (let i = 0; i < 26; i++) {
        const a = rand() * 6.28,
            x = Math.sin(a) * 210,
            z = Math.cos(a) * 210,
            y = 41 + rand() * 65;
        for (let j = 0; j < 6; j++) clouds.oval(x + rand() * 30, y + rand() * 6, z + rand() * 18, 10 + rand() * 16, 1 + rand() * 4, 16, 0xfffcf4, 6);
    }
    clouds.add(scene, new T.MeshBasicMaterial({ vertexColors: true, fog: false, transparent: true, opacity: 0.36, depthWrite: false, side: T.FrontSide }));
}
function ground(scene: T.Scene, material: T.Material) {
    const rand = random(18);
    const grid = new T.PlaneGeometry(288, 288, 240, 240);
    grid.rotateX(-Math.PI / 2);
    const points = grid.attributes.position;
    const rgb: number[] = [];
    const col = new T.Color();
    for (let i = 0; i < points.count; i++) {
        const x = points.getX(i),
            z = points.getZ(i),
            y = height(x, z);
        points.setY(i, y);
        const d = Math.abs(x - stream(z));
        const trail = Math.abs(x - 1.6 * Math.sin((z - 26) * 0.23));
        const path = trail < 1.17 + 0.27 * Math.cos(z) && z < 48 && z > -40;
        col.setHex(d < 5.4 ? 0xbbab7e : path ? 0xc2a459 : forest(x, z) ? 0x699141 : 0x9cad44);
        let shade = 0.89 + rand() * 0.14 + 0.1 * Math.sin(x * 0.52 + z * 0.37);
        for (const p of nearby({ x, z })) {
            const dx = (p.x - x) / p.size,
                dz = (z - p.z) / p.size;
            if (p.type === 'rock') {
                if (Math.hypot(dx, dz) < 0.84) shade *= 0.64;
            } else if (Math.hypot(dx, dz) < 0.18 || (dx > 0 && dx < 0.78 && Math.abs(dz - dx * 0.57) < 0.21 * (1 - dx))) shade *= 0.49;
        }
        col.multiplyScalar(Math.max(0.23, shade));
        rgb.push(col.r, col.g, col.b);
    }
    grid.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    grid.computeVertexNormals();
    scene.add(new T.Mesh(grid, material));
    const water = new Batch();
    for (let z = -145; z < 145; z++) {
        const v = (z: number, side: number): V => [stream(z) + side, 0, z];
        water.tri(v(z, -6), v(z + 1, -6), v(z, 6), 0x39b6bd);
        water.tri(v(z, 6), v(z + 1, -6), v(z + 1, 6), 0x3eafbb);
        for (let j = 0; j < 6; j++) {
            const x = stream(z) + rand() * 8 - 4,
                k = z + rand();
            water.tri([x, 0.025, k], [x + 0.12, 0.025, k + 0.045], [x + rand() * 1.1, 0.025, k], 0xa6edf0);
        }
    }
    water.add(scene, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
}
function trees(scene: T.Scene, material: T.Material, invalidate: () => void, folder: string) {
    // All instances in a spatial batch share one near or distant mesh.
    const batches: { mesh: T.InstancedMesh; type: string; far: T.BufferGeometry }[] = [];
    const detail = new Map<string, T.BufferGeometry>();
    let disposed = false;
    const loader = new GLTFLoader();
    for (const type of folder ? ['pine', 'birch'] : []) {
        void loader.loadAsync(folder + type + '.glb').then(({ scene }) => {
            const tree = scene.getObjectByName(type);
            if (!(tree instanceof T.Mesh)) return;
            tree.material.dispose();
            if (disposed) return tree.geometry.dispose();
            detail.set(type, tree.geometry);
            invalidate();
        }, (error) => console.warn('Using lightweight ' + type, error));
    }
    const rand = random(512);
    const instances = new Map<(typeof props)[number], { mesh: T.InstancedMesh; index: number; matrix: T.Matrix4; hidden: boolean }>();
    for (const type of ['pine', 'birch', 'rock']) {
        const b = new Batch();
        if (type === 'rock') b.oval(0, 0.15, 0, 1, 0.75, 0.73, 0x939287, 6);
        else {
            const pine = type === 'pine';
            b.rod([0, -0.08, 0], [0, 0.89, 0], 0.039, 0.01, pine ? 0x67452c : 0xe9dbb9, 7);
            if (pine) {
                for (let j = 0; j < 5; j++) {
                    const y = 0.2 + j * 0.144,
                        w = 0.24 - j * 0.033;
                    const green = [0x194439, 0x205541, 0x276849, 0x367d50, 0x589247][j];
                    const ring: V[] = [];
                    for (let i = 0; i < 18; i++) {
                        const t = (i * Math.PI) / 9 + j,
                            r = w * (i % 2 ? 0.63 : 1);
                        ring.push([r * Math.cos(t), y + (i % 2 ? 0.07 : rand() * 0.036), r * Math.sin(t)]);
                    }
                    for (let i = 0; i < 18; i++) {
                        const a = ring[i],
                            c = ring[(i + 1) % 18];
                        b.tri(a, c, [0, Math.min(1.05, y + 0.34), 0], green, 0.84 + rand() * 0.25);
                        b.tri(a, c, [0, y + 0.035, 0], green, 0.53);
                    }
                }
            } else {
                for (let j = 0; j < 7; j++) {
                    const y = 0.44 + 0.052 * j,
                        x = Math.cos(2.4 * j) * 0.144,
                        z = Math.sin(2.4 * j) * 0.144;
                    b.rod([0, y - 0.18, 0], [x, y + 0.065, z], 0.016, 0.005, 0xb7ad8a, 4);
                    b.oval(x, y + 0.1, z, 0.17, 0.18, 0.17, j > 3 ? 0xffbd30 : 0xe38a21, 5);
                }
                b.oval(0, 0.88, 0, 0.195, 0.22, 0.21, 0xffda49);
            }
        }
        // Spatial batches allow frustum culling on mobile devices.
        const chunks = new Map<number, typeof props>();
        const geo = b.geometry();
        for (const p of props) {
            if (p.type !== type) continue;
            const key = Math.floor(p.x / 44) * 16 + Math.floor(p.z / 44);
            if (!chunks.has(key)) chunks.set(key, []);
            chunks.get(key)!.push(p);
        }
        for (const items of chunks.values()) {
            const mesh = new T.InstancedMesh(geo, material, items.length);
            const dummy = new T.Object3D();
            items.forEach((p, i) => {
                dummy.position.set(p.x, height(p.x, p.z) - 0.09, p.z);
                dummy.rotation.y = rand() * 6.28;
                dummy.scale.setScalar(p.size);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                mesh.setColorAt(i, new T.Color().setRGB(0.69 + rand() * 0.37, 0.72 + rand() * 0.36, 0.68 + rand() * 0.4));
                instances.set(p, { mesh, index: i, matrix: dummy.matrix.clone(), hidden: false });
            });
            mesh.computeBoundingSphere();
            if (type !== 'rock') {
                // Include the longest branches of the detailed meshes when culling.
                mesh.boundingSphere!.radius += 3;
                batches.push({ mesh, type, far: geo });
            }
            scene.add(mesh);
        }
    }
    const zero = new T.Matrix4().makeScale(0, 0, 0);
    // Hide an intervening canopy as a whole instead of pushing the camera inside the wolf.
    const clearView = (x: number, z: number, cam: T.Vector3) => {
        for (const { mesh, type, far } of batches) {
            const near = detail.get(type);
            if (!near) continue;
            const center = mesh.boundingSphere!.center;
            const limit = mesh.geometry === far ? 51 : 58;
            mesh.geometry = (center.x - x) ** 2 + (center.z - z) ** 2 < limit * limit ? near : far;
        }
        const vx = cam.x - x,
            vz = cam.z - z,
            length = vx * vx + vz * vz;
        for (const [p, slot] of instances) {
            const dx = p.x - x,
                dz = p.z - z;
            const t = clamp((dx * vx + dz * vz) / length, 0, 1);
            const bound = 0.36 + p.size * (p.type === 'rock' ? 0.86 : 0.29);
            const hidden = t > 0.06 && (dx - vx * t) ** 2 + (dz - vz * t) ** 2 < bound * bound;
            if (hidden === slot.hidden) continue;
            slot.hidden = hidden;
            slot.mesh.setMatrixAt(slot.index, hidden ? zero : slot.matrix);
            slot.mesh.instanceMatrix.needsUpdate = true;
        }
    };
    function destroy() {
        disposed = true;
        // Restore the shared far geometries for the normal scene cleanup.
        for (const batch of batches) batch.mesh.geometry = batch.far;
        detail.forEach((g) => g.dispose());
    }
    return { clearView, destroy };
}
/** Reuse twelve small meadow patterns. Only the nearby patches submit blades to the GPU. */
function meadow(scene: T.Scene, material: T.Material) {
    const rand = random(719);
    const grass = material.clone();
    const wind = { value: 0 };
    // Keep roots on the same height field as the animals, even at the banks.
    grass.onBeforeCompile = (shader) => {
        shader.uniforms.wind = wind;
        shader.vertexShader =
            'uniform float wind;\n' +
            shader.vertexShader.replace(
                '#include <begin_vertex>',
                `
            vec3 transformed = vec3(position);
            float x=position.x+modelMatrix[3].x;
            float z=position.z+modelMatrix[3].z;
            float hills=1.65+1.3*sin(x*.069)*cos(z*.054)+.78*sin(z*.09+x*.045)
                +.19*cos(x*.24+z*.17)+.13*sin(z*.31-x*.06);
            float bank=abs(x-21.-10.*sin(z*.073)-z*.17);
            transformed.y+=-.48+(hills+.62)*clamp((bank-2.)/8.,0.,1.)-modelMatrix[3].y;
            transformed.x+=max(0.,position.y)*.18*sin(x*1.6+z*.8+wind*2.);
        `,
            );
    };
    const patterns: T.BufferGeometry[] = [];
    for (let k = 0; k < 12; k++) {
        const b = new Batch();
        for (let i = 0; i < 420; i++) {
            const x = rand() * 6 - 3,
                z = rand() * 6 - 3,
                h = 0.09 + rand() * 0.25;
            const shade = [0x638d2b, 0x90b837, 0xb8c83e, 0xd7d358, 0x62862d][i % 5];
            for (let j = -1; j < 2; j++) {
                const o = rand() * 0.1;
                b.tri([x - 0.027, -0.13, z + o], [x + 0.033, -0.13, z - o], [x + j * 0.1, h * rand() + 0.065, z + 0.042], shade);
            }
            if (i % 13 === 0) {
                b.tri([x - 0.018, -0.08, z], [x + 0.014, -0.08, z], [x, h + 0.33, z], 0x65942d);
                const color = [0xfff9d1, 0xffb704, 0xbb8bff, 0xffffee, 0xfe9320][k % 5];
                for (let j = 0; j < (k % 5 === 2 ? 4 : 1); j++) {
                    const y = h + 0.08 + j * 0.083;
                    b.tri([x - 0.067, y + 0.06, z], [x, y - 0.043, z], [x + 0.07, y + 0.066, z], color);
                    b.tri([x, y + 0.06, z - 0.07], [x, y - 0.043, z], [x, y + 0.062, z + 0.088], color);
                }
            }
        }
        patterns.push(b.geometry());
    }
    const tiles: T.Mesh[] = [];
    for (let x = -120; x <= 120; x += 6)
        for (let z = -120; z <= 120; z += 6) {
            if (Math.abs(x - stream(z)) < 5) continue;
            const g = patterns[Math.floor(rand() * patterns.length)];
            const mesh = new T.Mesh(g, grass);
            mesh.position.set(x, height(x, z), z);

            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            scene.add(mesh);
            tiles.push(mesh);
        }
    return { tiles, wind };
}
/** @param folder the wild pack's address for the tree models; '' = the drawn trees only */
export function landscape(scene: T.Scene, invalidate: () => void, folder = '') {
    const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true });
    scene.fog = new T.FogExp2(0xbad6d8, 0.0104);
    const sun = new T.DirectionalLight(0xffeac3, 2.18);
    sun.position.set(6, 9, -4);
    scene.add(sun, new T.HemisphereLight(0xfffaff, 0xb4a1ac, 2.21));
    sky(scene);
    peaks(scene);
    ground(scene, mat);
    const forest = trees(scene, mat, invalidate, folder);
    return { ...meadow(scene, mat), ...forest };
}
