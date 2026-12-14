import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressWarlord } from './WarlordMaterial';

async function assets(signal: AbortSignal) {
    const keyText = location.hash.slice(1);
    if (!/^[\w-]{43}$/.test(keyText)) throw new Error('No preview key');
    const key = await crypto.subtle.importKey(
        'raw',
        Uint8Array.from(atob(keyText.replaceAll('-', '+').replaceAll('_', '/') + '='), (c) => c.charCodeAt(0)),
        'AES-GCM',
        false,
        ['decrypt'],
    );
    const response = await fetch('./warlord.bin', { signal, credentials: 'omit' });
    if (!response.ok) throw new Error('Missing Warlord');
    const data = new Uint8Array(await response.arrayBuffer());
    const packed = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) }, key, data.subarray(12));
    const html = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    signal.throwIfAborted();
    // Read only the two inert data blocks. Never run the preview's scripts.
    const read = (id: string) => {
        const marker = '<script id="' + id + '" type="application/octet-stream">';
        const start = html.indexOf(marker),
            end = html.indexOf('</script>', start);
        if (start < 0 || end < 0) throw new Error('Missing asset ' + id);
        return html.slice(start + marker.length, end);
    };
    const buf = await (await fetch('data:model/gltf-binary;base64,' + read('asset'), { signal })).arrayBuffer();
    return Promise.all([new GLTFLoader().parseAsync(buf, ''), new T.TextureLoader().loadAsync('data:image/png;base64,' + read('design'))]);
}

/** A transparent Three.js layer shared by the reels and the celebration screens. */
export class WarlordActor {
    private scene = new T.Scene();
    private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 12);
    private rim = new T.DirectionalLight(0xffaf75, 1.86);
    private gl = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    private mixer: T.AnimationMixer;
    private clips = new Map<string, T.AnimationAction>();
    private current?: T.AnimationAction;
    private palm: T.Object3D;
    private idle = 0;
    private last = 0;

    private constructor(
        private root: T.Group,
        private ref: T.Texture,
        animations: T.AnimationClip[],
    ) {
        this.gl.setSize(640, 640, false);
        this.camera.position.z = 5;
        dressWarlord(root, ref, this.gl);
        this.mixer = new T.AnimationMixer(root);
        for (const clip of animations) this.clips.set(clip.name, this.mixer.clipAction(clip));
        this.palm = root.getObjectByName('MiddleBaseL')!;
        const sun = new T.DirectionalLight(0xfff0e2, 1.68),
            edge = new T.DirectionalLight(0xb6dfff, 0.96);
        sun.position.set(-5, 7, 5);
        this.rim.position.set(-4, 3, -4);
        edge.position.set(4, 4, 0);
        this.scene.add(root, sun, this.rim, edge, new T.HemisphereLight(0xfff4f0, 0xc3ac98, 1.02));
        // Face the reels on the left. Mirror the canvas in Pixi, not the skeleton.
        root.rotation.y = 0.23;
    }
    static async load(signal: AbortSignal) {
        const [gltf, ref] = await assets(signal);
        signal.throwIfAborted();
        return new WarlordActor(gltf.scene, ref, gltf.animations);
    }
    get canvas() {
        return this.gl.domElement;
    }
    get hand() {
        const p = this.palm.getWorldPosition(new T.Vector3()).project(this.camera);
        return { x: -p.x * 0.5, y: (p.y + 1) * 0.5 };
    }
    draw(t: number, phase: string, elapsed: number, level: number, moon: boolean, portrait: boolean, focus: number) {
        const dt = Math.max(0, Math.min(0.1, t - this.last));
        this.last = t;
        const intro = phase === 'intro',
            big = phase === 'big';
        const next = this.clips.get(intro ? 'Free Spins' : big ? 'Big Win' : 'Idle')!;
        if (this.current !== next) {
            const previous = this.current;
            next.reset().play();
            next.paused = true;
            next.setLoop(T.LoopOnce, 1);
            next.clampWhenFinished = true;
            if (previous) previous.crossFadeTo(next, 0.19, false);
            this.current = next;
        }
        if (!intro && !big) this.idle = (this.idle + dt) % 6;
        next.time = intro ? Math.min(elapsed, 2.65) : big ? 3.8 * Math.min(1, elapsed / (2.6 + level * 0.35)) : this.idle;
        this.mixer.update(dt);
        this.rim.color.setHex(moon ? 0x76ceff : 0xffaf75);
        const top = 1.96 + (intro ? 0.42 : big ? 0.06 : 0) * focus;
        const height = T.MathUtils.lerp(portrait ? 1.03 : 1.99, intro ? 2.43 : 2.08, focus);
        this.camera.top = top;
        this.camera.bottom = top - height;
        this.camera.left = -height / 2;
        this.camera.right = height / 2;
        this.camera.updateProjectionMatrix();
        this.gl.render(this.scene, this.camera);
    }
    destroy() {
        this.mixer.stopAllAction();
        this.mixer.uncacheRoot(this.root);
        const textures = new Set<T.Texture>([this.ref]),
            mats = new Set<T.Material>();
        this.root.traverse((m) => {
            if (m instanceof T.SkinnedMesh) m.skeleton.dispose();
            if (m instanceof T.Mesh) {
                m.geometry.dispose();
                mats.add(m.material);
            }
        });
        for (const mat of mats) {
            for (const value of Object.values(mat)) if (value instanceof T.Texture) textures.add(value);
            mat.dispose();
        }
        textures.forEach((texture) => texture.dispose());
        this.gl.dispose();
        this.gl.forceContextLoss();
    }
}
