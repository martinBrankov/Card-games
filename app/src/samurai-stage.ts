import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildGuardian, pose, durations, type Clip } from './components/SamuraiRig';

const canvas = document.querySelector('canvas')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const time = document.querySelector<HTMLInputElement>('#time')!;
const status = document.getElementById('status')!;
const speed = document.querySelector<HTMLButtonElement>('#speed')!;
const controls = document.querySelectorAll<HTMLButtonElement>('[data-clip]');
const readout = document.querySelector('output')!;
const frontPitch = 0.065;
let clip: Clip = 'idle',
    clock = 0,
    rate = 1,
    paused = false,
    yaw = 0,
    pitch = frontPitch;
function pause(value: boolean) {
    paused = value;
    play.textContent = value ? '▶' : 'Ⅱ';
    play.setAttribute('aria-label', value ? 'Пускане' : 'Пауза');
}
function select(name: Clip) {
    clip = name;
    clock = 0;
    time.max = String(durations[name]);
    pause(false);
    controls.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.clip === name)));
}
controls.forEach((b) => (b.onclick = () => select(b.dataset.clip as Clip)));
play.onclick = () => pause(!paused);
time.oninput = () => {
    pause(true);
    clock = time.valueAsNumber;
};
speed.onclick = () => {
    rate = rate === 1 ? 0.5 : rate === 0.5 ? 0.25 : 1;
    speed.textContent = rate + '×';
};
let closeUp = false;
function resetCamera() {
    closeUp = false;
    yaw = 0;
    pitch = frontPitch;
}
document.getElementById('reset-camera')!.onclick = resetCamera;
document.getElementById('reset')!.onclick = () => {
    resetCamera();
    select(clip);
};
let dragX = 0,
    dragY = 0;
let downX = 0,
    downY = 0,
    lastTap = -Infinity,
    tapX = 0,
    tapY = 0;
canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    downX = dragX = e.clientX;
    downY = dragY = e.clientY;
};
canvas.onpointerup = (e) => {
    if (!e.isPrimary || Math.hypot(e.clientX - downX, e.clientY - downY) > 8) {
        lastTap = -Infinity;
        return;
    }
    if (e.timeStamp - lastTap < 340 && Math.hypot(tapX - e.clientX, tapY - e.clientY) < 36) {
        closeUp = !closeUp;
        lastTap = -Infinity;
    } else {
        lastTap = e.timeStamp;
        tapX = e.clientX;
        tapY = e.clientY;
    }
};
canvas.onpointermove = (e) => {
    if (!e.isPrimary || !canvas.hasPointerCapture(e.pointerId)) return;
    yaw += ((e.clientX - dragX) * 2 * Math.PI) / canvas.clientWidth;
    pitch = T.MathUtils.clamp(pitch + ((e.clientY - dragY) * 4) / canvas.clientHeight, -Math.PI / 2, Math.PI / 2);
    dragX = e.clientX;
    dragY = e.clientY;
};
document.onkeydown = (e) => {
    if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        pause(!paused);
    }
};
async function start() {
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    const loader = new T.TextureLoader();
    const [atlas, weave, portrait, profile] = await Promise.all(
        ['costume', 'weave', 'face', 'profile'].map(async (name) => {
            const tex = await loader.loadAsync('./asset-packs/gold/games/samurai/' + name + '.webp');
            tex.colorSpace = T.SRGBColorSpace;
            return tex;
        }),
    );
    const scene = new T.Scene(),
        camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 16000);
    const rig = buildGuardian(atlas, weave, portrait, profile),
        turntable = new T.Group();
    // The Blender asset uses metres and a pivot at the neck. Keep the
    // original knot until the GLB has loaded, including on slow connections.
    new GLTFLoader().load(
        './asset-packs/gold/games/samurai/chonmage.glb',
        ({ scene: hair }) => {
            hair.scale.setScalar(1600);
            rig.head.getObjectByName('LegacyKnot')?.removeFromParent();
            rig.head.add(hair);
        },
        undefined,
        () => console.warn('Samurai hair unavailable; using built-in knot.'),
    );
    turntable.add(rig.root);
    scene.add(turntable);

    const sun = new T.DirectionalLight(0xffedda, 2.04);
    sun.position.set(-5, 7, 5);
    const rim = new T.DirectionalLight(0xff994c, 3.1);
    rim.position.set(-4, 3, -4);
    const edge = new T.DirectionalLight(0x9bdcff, 1.3);
    edge.position.set(4, 4, 0);
    scene.add(sun, rim, edge, new T.HemisphereLight(0xfff4f0, 0xc3ac98, 1.14));
    const shadow = new T.Mesh(
        new T.PlaneGeometry(2050, 1330),
        new T.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { opacity: { value: 1 } },
            vertexShader: 'varying vec2 v;void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
            fragmentShader:
                'varying vec2 v;uniform float opacity; void main(){gl_FragColor=vec4(.02,.006,.02,opacity*(1.-smoothstep(.0,.5,length(v-.5))));}',
        }),
    );
    shadow.rotation.x = -Math.PI / 2;
    scene.add(shadow);
    const ring = new T.Mesh(
        new T.RingGeometry(969, 976, 96),
        new T.MeshBasicMaterial({ color: 0xffbb60, transparent: true, opacity: 0.46 }),
    );
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    const sparks = new T.Group();
    scene.add(sparks);
    const gem = new T.OctahedronGeometry(1),
        sparkMat = new T.MeshBasicMaterial({ color: 0xffdf8a });
    for (let i = 0; i < 80; i++) sparks.add(new T.Mesh(gem, sparkMat));
    const glow = new T.PointLight(0xffbf55, 0, 2400);
    glow.position.set(0, 2080, 710);
    scene.add(glow);
    const target = new T.Vector3();
    let last = 0;
    function resize() {
        const w = canvas.clientWidth,
            h = canvas.clientHeight;
        renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(2300000 / (w * h))));
        renderer.setSize(w, h, false);
    }
    new ResizeObserver(resize).observe(canvas);
    resize();
    status.hidden = true;
    renderer.setAnimationLoop((ms) => {
        const dt = Math.max(0, Math.min(0.075, (ms - last) / 1000));
        last = ms;
        const len = durations[clip];
        if (!paused) clock = (clock + dt * rate) % len;
        time.value = String(clock);
        readout.value = clock.toFixed(2) + ' / ' + len.toFixed(1);
        const { arc, cheer, land, spin } = pose(rig, clip, clock);
        turntable.rotation.y = yaw;
        const w = canvas.clientWidth,
            h = canvas.clientHeight,
            foot = document.querySelector('section')!.getBoundingClientRect().top - 22;
        const top = w < 750 ? document.querySelector('header')!.getBoundingClientRect().bottom + 7 : 12;
        const fullHeight = clip === 'free' ? 3890 : 3110;
        const fullWidth = clip === 'idle' ? 1740 : clip === 'big' ? 2940 : 2760;
        const px = closeUp ? Math.min((foot - top) / 910, w / 725) : Math.min((foot - top) / fullHeight, w / fullWidth);
        // Orbit about the centre of the clip so jumping never shifts the camera.
        target.set(0, fullHeight / 2, 0);
        if (closeUp) rig.head.getWorldPosition(target);
        camera.position.set(0, 8300 * Math.sin(pitch), 8300 * Math.cos(pitch)).add(target);
        camera.rotation.x = -pitch;
        const center = (foot + top) / 2;
        camera.left = -w / 2 / px;
        camera.right = -camera.left;
        camera.top = center / px;
        camera.bottom = (center - h) / px;
        camera.updateProjectionMatrix();
        shadow.material.uniforms.opacity.value = 0.93 - arc * 0.66;
        ring.material.color.setHex(clip === 'free' ? 0x71eaff : 0xffc674);
        ring.material.opacity = 0.4 + 0.53 * (land + cheer);
        const power = clip === 'big' ? cheer : spin;
        glow.intensity = power * 500000;
        glow.color.copy(ring.material.color);
        sparkMat.color.copy(glow.color);
        sparks.visible = power > 0.003;
        if (sparks.visible)
            sparks.children.forEach((s, i) => {
                const f = (i * 0.618 + clock * 0.79) % 1,
                    a = clock * 3.2 + i * 2.39;
                const radius = clip === 'big' ? 530 + f * 925 : 680 + f * 580;
                s.position.set(
                    Math.sin(a) * radius,
                    clip === 'big' ? 1570 + f * 1710 : arc * 500 + f * 2630,
                    Math.cos(a) * radius,
                );
                s.scale.setScalar(17 * Math.sin(f * Math.PI) * power);
                s.scale.y *= 1.8;
            });
        renderer.render(scene, camera);
    });
}
void start().catch((error) => {
    console.error(error);
    status.textContent = 'Неуспешно зареждане на 3D сцената. Провери WebGL 2 и презареди.';
});
