import * as T from 'three';
import { AdventureModels } from './AdventureModels';
import { model } from './models';
import { terrain } from './terrain';
import { clamp, land, distance, reach, type State } from './world';

export class Scene {
    private renderer = new T.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    readonly canvas = this.renderer.domElement;
    private scene = new T.Scene();
    private camera = new T.PerspectiveCamera(56, 1, 0.08, 240);
    private mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    private gold = new T.MeshBasicMaterial({ color: 0xffdd52, side: T.DoubleSide });
    private target = new T.Mesh(new T.OctahedronGeometry(0.66), this.gold);
    private ring = new T.Mesh(new T.RingGeometry(1.75, 1.93, 42), this.gold);
    private pulse = new T.Mesh(new T.RingGeometry(0.94, 1, 44), new T.MeshBasicMaterial({ color: 0x79ffff, side: T.DoubleSide, transparent: true }));
    private flame = new T.Mesh(new T.CylinderGeometry(0.13, 0.96, 1, 9), new T.MeshBasicMaterial({ color: 0xff7c21 }));
    private shadow = new T.Mesh(
        new T.CircleGeometry(1.14, 20),
        new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            vertexShader: 'varying vec2 vShadow; void main(){ vShadow=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader: 'varying vec2 vShadow; void main(){ gl_FragColor=vec4(.04,.08,.14,.42*(1.-smoothstep(.15,1.,length(vShadow)))); }',
        }),
    );
    private cache = new Map<string, T.Group>();
    private models: AdventureModels;
    constructor(invalidate: () => void = () => {}) {
        this.models = new AdventureModels(invalidate);
    }
    private initialized = false;
    private size = 1;
    resize(w: number, h: number) {
        this.size = w / h;
        this.camera.aspect = this.size;
        const d = Math.min(window.devicePixelRatio || 1, 1.65, 1440 / Math.max(w, h));
        this.renderer.setSize(Math.max(1, w * d), Math.max(1, h * d), false);
    }
    private init(s: State) {
        this.initialized = true;
        const sun = new T.DirectionalLight(0xffedce, 2.13);
        sun.position.set(-20, 31, 11);
        this.scene.add(new T.HemisphereLight(0xfffaff, 0xb0a2be, 1.72), sun, this.target, this.ring, this.shadow, this.pulse, this.flame);
        this.ring.rotation.x = this.shadow.rotation.x = this.pulse.rotation.x = -Math.PI / 2;
        terrain(this.scene, this.mat, s.mode);
    }
    private put(id: string, kind: string, x: number, y: number, z: number, yaw: number, t: number, walk: number, scale = 1) {
        const key = id + kind;
        let group = this.cache.get(key);
        if (!group) {
            group = model(kind, this.mat);
            group.scale.multiplyScalar(scale);
            this.cache.set(key, group);
            this.scene.add(group);
        }
        this.models.attach(group, kind);
        this.models.animate(group, t, walk);
        group.visible = true;
        group.position.set(x, y, z);
        group.rotation.y = -yaw;
        for (const mesh of group.children) {
            if (mesh.name.startsWith('wing')) mesh.rotation.z = (mesh.name === 'wingL' ? -1 : 1) * (0.13 + 0.34 * Math.sin(t * 4.8));
            else if (mesh.name.startsWith('leg')) mesh.rotation.x = (mesh.name === 'legL' ? -1 : 1) * 0.52 * Math.sin(walk);
            else if (mesh.name === 'tail') mesh.rotation.y = 0.47 * Math.sin(t * 5 + walk * 0.29);
        }
        return group;
    }
    draw(s: State) {
        if (!this.initialized) this.init(s);
        for (const child of this.cache.values()) child.visible = false;
        const { mode: m, time: t, x, z, yaw, view } = s,
            ground = land(m, x, z),
            y = ground + s.altitude;
        const air = m === 'dragon' || m === 'eagle',
            ship = m === 'pirate';
        const center = ship ? 2 : m === 'west' || m === 'dino' ? 1.31 : m === 'space' || air || m === 'shark' ? 0 : 0.95;
        const growth = m === 'dino' ? 1 + s.score * 0.14 : m === 'dragon' ? 1 + s.score * 0.08 : 1;
        // Give the player a three-quarter view before steering takes over.
        const pose =
            yaw -
            (ship ? 1.08 : m === 'jeep' || m === 'space' ? 0.39 : m === 'dragon' || m === 'eagle' ? 0.23 : 0.88) * Math.max(0, 1 - t / 0.58) ** 2;
        const hero = this.put(
            'player',
            m,
            x,
            y + (s.altitude || ship ? 0.1 * Math.sin(t * 3) : 0.049 * Math.sin(s.stride * 3)),
            z,
            pose,
            t,
            s.stride * 1.72,
        );
        hero.scale.setScalar(growth);
        if (m === 'space' || air || ship) hero.rotation.z = 0.067 * Math.sin(t * 2.9);
        if (m === 'jeep') hero.rotation.x = Math.atan((land(m, x, z + 0.8) - land(m, x, z - 0.8)) / 1.6) * -1;
        this.shadow.visible = m !== 'space';
        this.shadow.position.set(x, ground + 0.093, z);
        const person = m === 'island' || m === 'city' || m === 'kingdom';
        this.shadow.scale.set((person ? 0.69 : ship ? 0.92 : 1.04) * growth, (person ? 0.72 : ship ? 2.45 : 1.65) * growth, 1);
        this.shadow.rotation.set(-Math.PI / 2, 0, -pose, 'YXZ');
        const camera = this.camera;
        const dist =
            (m === 'dragon' ? 8.55 : ship ? 7.4 : air || m === 'space' ? 6.62 : 5.54) *
            Math.max(1, (m === 'space' || m === 'west' ? 0.75 : 0.674) / this.size) *
            Math.sqrt(growth);
        camera.fov = this.size < 0.72 ? 65 : 55;
        camera.updateProjectionMatrix();
        const high = dist * (air ? 0.51 : ship ? 0.4 : 0.45);
        const lateral = ship ? dist * 0.42 : 0;
        camera.position.set(
            x - Math.sin(view) * dist + Math.cos(view) * lateral,
            y + center + high,
            z + Math.cos(view) * dist + Math.sin(view) * lateral,
        );
        const aim = air ? 0.172 : m === 'space' ? 0.226 : 0.189;
        camera.lookAt(x + Math.cos(view) * lateral * 0.25, y + center + dist * aim, z + Math.sin(view) * lateral * 0.25);
        const a = s.items[s.goal];
        for (const [index, v] of [...s.items, ...s.danger].entries()) {
            let k = v.kind;
            if (v.done) {
                if (k === 'fort') k = 'captured';
                else if (k === 'plot' || k === 'camp') k = 'house';
                else continue;
            }
            const held = s.carried === index && m === 'eagle';
            const base = land(m, v.x, v.z);
            let h = k === 'fish' ? (m === 'shark' ? 2.75 : 0.49) : k === 'jelly' ? 2.5 : k === 'wyvern' ? 7 : m === 'space' ? 4 : 0;
            if (held) h = y - 0.47;
            const walking = ['raptor', 'rex', 'ghoul', 'gazelle', 'mustang', 'raider', 'guest', 'fish', 'corsair', 'wyvern', 'rival'].includes(k);
            const size = k === 'raptor' ? 0.64 : k === 'rex' ? 1.67 : k === 'wyvern' ? 0.57 : k === 'corsair' ? 0.79 : k === 'fort' ? 1.28 : 1;
            const g = this.put(String(index), k, v.x, base + h, v.z, walking ? v.yaw : 0, t + index, walking ? t * v.speed * 2 : 0, size);
            if (k === 'planet') {
                g.rotation.y = t * 0.27;
                g.rotation.z = index * 0.74;
            }
            if (k === 'gate' && index) {
                const from = s.items[index - 1];
                g.rotation.y = -Math.atan2(v.x - from.x, from.z - v.z);
            }
            if (
                !held &&
                (distance(camera.position, v) < 3.15 ||
                    (['fort', 'captured', 'house', 'keep', 'planet', 'station', 'shelter', 'dock'].includes(k) && distance(s, v) < 2.78))
            )
                g.visible = false;
            if (v === a) {
                const top =
                    k === 'fort'
                        ? 9
                        : k === 'gate'
                          ? 6
                          : k === 'planet' || k === 'station'
                            ? 4
                            : k === 'nest'
                              ? 4
                              : k === 'rex'
                                ? 5
                                : ['keep', 'shelter', 'dock'].includes(k)
                                  ? 7
                                  : 3;
                this.target.position.set(v.x, base + h + top + 0.3 * Math.sin(t * 4), v.z);
                this.target.rotation.y = t * 2;
                this.ring.position.set(v.x, base + (m === 'space' ? h - 3 : 0.2), v.z);
                this.ring.scale.setScalar(k === 'fort' || m === 'space' ? 2 : 1.15);
            }
        }
        if (m === 'lion')
            for (let i = 0; i < Math.floor(s.score / 2); i++) {
                const vx = x + Math.cos(yaw) * (i ? 2 : -2) - Math.sin(yaw) * 1.3,
                    vz = z + Math.sin(yaw) * (i ? 2 : -2) + Math.cos(yaw) * 1.3;
                this.put('ally' + i, 'lioness', vx, land(m, vx, vz), vz, yaw, t, s.stride * 1.74, 0.94);
            }
        this.pulse.visible = s.burst > 0 || s.charge > 0;
        if (this.pulse.visible) {
            this.pulse.position.set(x, y + 0.38, z);
            this.pulse.scale.setScalar(s.burst > 0 ? 1 + (0.62 - s.burst) * 15 : 1 + s.charge * 3);
            this.pulse.material.opacity = clamp(s.burst * 3 + s.charge, 0.1, 1);
        }
        this.flame.visible = m === 'dragon' && s.action && distance(s, a) <= reach(s);
        if (this.flame.visible) {
            const mouth = hero.localToWorld(new T.Vector3(0, 0.64, -2.16)),
                end = new T.Vector3(a.x, land(m, a.x, a.z) + 4, a.z);
            this.flame.position.copy(mouth).lerp(end, 0.5);
            this.flame.scale.y = mouth.distanceTo(end);
            this.flame.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), mouth.sub(end).normalize());
            this.flame.material.color.setHex(Math.sin(t * 28) > 0 ? 0xffdc41 : 0xff6611);
        }
        if (m === 'island') this.mat.color.setRGB(1, 1 - s.time * 0.0034, 1 - s.time * 0.0055);
        this.renderer.render(this.scene, camera);
    }
    destroy() {
        this.models.destroy();
        this.scene.traverse((obj) => {
            if (obj instanceof T.Mesh) {
                obj.geometry.dispose();
                for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) mat.dispose();
            }
        });
        if (this.scene.background instanceof T.Texture) this.scene.background.dispose();
        this.cache.clear();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
    }
}
