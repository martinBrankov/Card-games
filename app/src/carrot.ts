import { requirePlayer } from './playerAccess';
import { Application, Container, Graphics, RenderContainer, Sprite, Texture } from 'pixi.js';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SharedThreePass } from './components/SharedThreePass';

await requirePlayer();

const el = (id: string) => document.getElementById(id)!;
const asset = (file: string) => './asset-packs/carrot/' + file;
const names = ['forest', 'ground', 'ledge', 'tree', 'bush', 'carrot', 'gem', 'heart', 'ogre', 'bat', 'gate'];
const end = 5400,
    clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(n, b));
const keys = new Set<string>();
let audio: AudioContext | undefined,
    sound = true;
function tone(f: number, to: number, length = 0.13) {
    if (!audio || !sound) return;
    const o = audio.createOscillator(),
        g = audio.createGain(),
        t = audio.currentTime;
    o.type = 'triangle';
    o.frequency.value = f;
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.value = 0.12;
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(t + length);
}
async function start() {
    const canvas = document.querySelector('canvas')!;
    const context = canvas.getContext('webgl2', { alpha: false, depth: true, stencil: true, antialias: true });
    if (!context) throw Error('WebGL 2');
    const app = new Application();
    await app.init({
        canvas,
        context,
        preference: 'webgl',
        resizeTo: window,
        autoDensity: true,
        resolution: Math.min(devicePixelRatio, 2),
        background: 0x98dfed,
    });
    const textures: Record<string, Texture> = {};
    const [hero, coat] = await Promise.all([
        new GLTFLoader().loadAsync(asset('hero.glb')),
        new T.TextureLoader().loadAsync(asset('coat.webp')),
        ...names.map(async (name) => {
            const img = new Image();
            img.src = asset(name + '.webp');
            await img.decode();
            textures[name] = Texture.from(img);
        }),
    ]);
    document.querySelectorAll<HTMLImageElement>('[data-icon]').forEach((i) => (i.src = asset(i.dataset.icon + '.webp')));
    const root = app.stage,
        bg = root.addChild(new Container()),
        trees = root.addChild(new Container()),
        world = root.addChild(new Container());
    function sprite(parent: Container, name: string, x: number, y: number, w: number, h = 0) {
        const s = parent.addChild(new Sprite(textures[name]));
        s.anchor.set(0.5, 1);
        s.position.set(x, y);
        s.width = w;
        s.height = h || (w * s.texture.height) / s.texture.width;
        return s;
    }
    const sky = sprite(bg, 'forest', 0, 0, 1);
    for (let i = 0; i < 15; i++) {
        const x = i * 789 - 48;
        const tree = sprite(trees, 'tree', x, 48, 402 + ((i * 91) % 130));
        tree.tint = 0x91c9bc;
        tree.alpha = 0.83;
        if (i % 2) tree.scale.x *= -1;
        sprite(trees, 'bush', x + 155, 24, 164 + (i % 3) * 52);
    }
    const ground = world.addChild(new Container());
    ground.addChild(new Graphics().rect(-1500, 170, 11000, 1500).fill(0x302021));
    for (let i = -1; i < 9; i++) {
        const strip = sprite(ground, 'ground', i * 1040 + 520, 255, 1042, 344);
        if (i % 2) strip.scale.x *= -1;
    }
    const pads = [
        [415, 135, 234],
        [708, 265, 215],
        [1020, 150, 265],
        [1440, 130, 220],
        [1710, 260, 210],
        [1950, 385, 230],
        [2280, 246, 260],
        [2560, 125, 190],
        [2990, 130, 260],
        [3300, 270, 240],
        [3590, 400, 212],
        [3860, 270, 225],
        [4120, 130, 218],
        [4500, 145, 250],
        [4810, 275, 250],
        [5080, 135, 225],
    ];
    for (const [x, h, w] of pads) sprite(world, 'ledge', x, -h + 75, w, 90);
    sprite(world, 'gate', end, 5, 220);
    const items: { s: Sprite; x: number; h: number; kind: string }[] = [];
    function item(kind: string, x: number, h: number) {
        items.push({ s: sprite(world, kind, x, -h, kind === 'carrot' ? 38 : 49), x, h, kind });
    }
    for (const x of [
        214, 275, 336, 565, 626, 870, 931, 992, 1260, 1321, 1382, 1610, 1671, 1732, 2120, 2181, 2242, 2460, 2521, 2800, 2861,
        2922, 3160, 3221, 3490, 3551, 3612, 3990, 4051, 4112, 4280, 4341, 4680, 4741, 4802, 5190, 5251,
    ])
        item('carrot', x, 56);
    pads.forEach(([x, h], i) => {
        if ([1, 4, 5, 7, 9, 10, 13, 14].includes(i)) item('gem', x, h + 65);
        else if (i === 3 || i === 11) item('heart', x, h + 62);
        else for (const off of [-52, 12, 76]) item('carrot', x + off, h + 55);
    });
    const foes = [
        [640, 0],
        [1040, 150],
        [1220, 0],
        [1570, 180],
        [1930, 0],
        [2300, 246],
        [2700, 0],
        [3000, 130],
        [3260, 0],
        [3600, 240],
        [3860, 0],
        [4120, 130],
        [4490, 0],
        [4790, 275],
        [5000, 0],
    ].map(([x, h], i) => {
        const fly = [3, 5, 9, 13].includes(i);
        const s = sprite(world, fly ? 'bat' : 'ogre', x, -h, fly ? 94 : 77);
        return { s, x, h, fly, scale: s.scale.x };
    });
    const shadow = world.addChild(new Graphics().ellipse(0, 0, 44, 9).fill({ color: 0x312016, alpha: 0.4 }));
    const actor = world.addChild(new Container());
    const scene = new T.Scene(),
        camera = new T.OrthographicCamera(-1.3, 1.3, 2.4, -0.2, 0.1, 15);
    camera.position.z = 5;
    const pass = new SharedThreePass(scene, camera);
    let firstFrame = true;
    coat.colorSpace = T.SRGBColorSpace;
    hero.scene.traverse((m) => {
        if (m instanceof T.Mesh) {
            m.frustumCulled = false;
            m.material = new T.MeshStandardMaterial({ map: coat, roughness: 0.82 });
        }
    });
    const key = new T.DirectionalLight(0xffefd5, 2.15);
    key.position.set(3, 5, 4);
    const rim = new T.DirectionalLight(0xfff4b0, 2.6);
    rim.position.set(-3, 4, -3);
    scene.add(hero.scene, new T.HemisphereLight(0xffffff, 0xffdbcb, 1.85), key, rim);
    const mixer = new T.AnimationMixer(hero.scene);
    mixer.clipAction(hero.animations[0]).play();
    actor.addChild(
        new RenderContainer((renderer) => {
            // Pixi may leave unpack flags on after its first sprite upload.
            if (firstFrame) {
                context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
                context.pixelStorei(context.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
                firstFrame = false;
            }
            if (!pass.render(renderer, actor.worldTransform, 180, 180, 0.5)) el('title').textContent = 'Необходим е WebGL 2';
        }),
    );
    const effects = world.addChild(new Graphics());
    const front = root.addChild(new Container());
    for (let i = 0; i < 23; i++) {
        const b = sprite(front, 'bush', i * 425 + 30, 213 + (i % 3) * 20, 315 + ((i * 71) % 106));
        b.tint = 0x589795;
        if (i % 2) b.scale.x *= -1;
    }
    const motes = root.addChild(new Graphics());
    let time = 0,
        x = 136,
        h = 0,
        vx = 0,
        vy = 0,
        facing = 1,
        standing = 0,
        hp = 3,
        carrots = 0,
        gems = 0,
        kills = 0,
        immune = 0,
        hit = 0,
        cool = 0,
        cam = 0,
        lift = 0,
        grace = 0,
        attackBuffer = 0,
        buffer = 0;
    let state: 'play' | 'pause' | 'won' | 'lost' = 'play';
    const particles: { x: number; y: number; vx: number; vy: number; life: number; color: number }[] = [];
    function burst(px: number, py: number, color: number) {
        for (let i = 0; i < 13; i++)
            particles.push({
                x: px,
                y: py,
                vx: Math.random() * 340 - 170,
                vy: -Math.random() * 330,
                life: 0.25 + Math.random() * 0.25,
                color,
            });
    }
    function hud() {
        el('food').textContent = String(carrots);
        el('gems').textContent = gems + '/8';
        el('hp').replaceChildren(
            ...Array.from({ length: 3 }, (_, i) => {
                const a = new Image();
                a.src = asset('heart.webp');
                a.style.opacity = i < hp ? '1' : '.22';
                return a;
            }),
        );
    }
    function mode(next: typeof state) {
        state = next;
        keys.clear();
        attackBuffer = buffer = 0;
        el('veil').hidden = next === 'play';
        el('resume').hidden = next !== 'pause';
        el('again').hidden = false;
        if (next === 'play') return;
        el('title').textContent = next === 'pause' ? 'Пауза' : next === 'won' ? 'Гората е спасена!' : 'Опитай пак!';
        el('summary').innerText =
            'Моркови ' + carrots + '  •  Кристали ' + gems + '/8\nПобедени врагове ' + kills + '/' + foes.length;
        if (next === 'won') tone(450, 1500, 0.7);
    }
    function reset() {
        x = 136;
        time = h = vx = vy = standing = carrots = gems = kills = immune = hit = cool = cam = lift = grace = 0;
        hp = 3;
        facing = 1;
        particles.length = 0;
        for (const a of [...foes, ...items]) a.s.visible = true;
        hud();
        mode('play');
    }
    el('pause').onclick = () => mode('pause');
    el('again').onclick = reset;
    el('resume').onclick = () => mode('play');
    el('sound').onclick = () => {
        sound = !sound;
        el('waves').style.opacity = sound ? '1' : '0';
        tone(440, 880);
    };
    const codes: Record<string, string> = {
        ArrowLeft: 'Left',
        ArrowRight: 'Right',
        ArrowDown: 'Down',
        ArrowUp: 'Up',
        Space: 'Up',
        KeyA: 'Left',
        KeyD: 'Right',
        KeyW: 'Up',
        KeyS: 'Down',
        KeyX: 'Hit',
        KeyF: 'Hit',
    };
    function press(k: string) {
        if (state !== 'play') return;
        audio ??= new AudioContext();
        if (audio.state === 'suspended') void audio.resume();
        keys.add(k);
        el('hint').style.opacity = '0';
        if (k === 'Up') buffer = 0.15;
        if (k === 'Hit') attackBuffer = 0.12;
        if (k === 'Down' && h > 0) {
            standing = -1;
            grace = 0;
            h -= 2;
            vy = -500;
        }
    }
    window.onkeydown = (e) => {
        if (e.repeat) return;
        if (e.code === 'Escape' || e.code === 'KeyP') {
            if (state === 'play' || state === 'pause') mode(state === 'play' ? 'pause' : 'play');
            return;
        }
        if (codes[e.code]) {
            e.preventDefault();
            press(codes[e.code]);
        }
    };
    window.onkeyup = (e) => keys.delete(codes[e.code]);
    window.onblur = () => {
        if (state === 'play') mode('pause');
    };
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-key]')) {
        const k = btn.dataset.key!;
        btn.onpointerdown = (e) => {
            btn.setPointerCapture(e.pointerId);
            press(k);
            btn.classList.add('active');
        };
        btn.onlostpointercapture = () => {
            keys.delete(k);
            btn.classList.remove('active');
        };
    }
    window.oncontextmenu = (e) => e.preventDefault();
    // Simulate in short steps so a slow frame cannot skip a platform or enemy.
    function step(dt: number) {
        time += dt;
        immune -= dt;
        hit -= dt;
        cool -= dt;
        buffer -= dt;
        const dir = Number(keys.has('Right')) - Number(keys.has('Left'));
        if (dir) facing = dir;
        vx += (dir * 374 - vx) * Math.min(1, dt * 19);
        x = clamp(x + vx * dt, 42, end);
        if (standing >= 0) grace = 0.09;
        else grace -= dt;
        if (buffer > 0 && grace > 0) {
            vy = 812;
            standing = -1;
            grace = buffer = 0;
            tone(285, 700, 0.22);
        }
        attackBuffer -= dt;
        if ((attackBuffer > 0 || keys.has('Hit')) && cool <= 0) {
            attackBuffer = 0;
            hit = 0.21;
            cool = 0.35;
            tone(360, 62);
        }
        const prev = h;
        vy -= 1770 * dt;
        h += vy * dt;
        standing = -1;
        if (vy <= 0) {
            for (const [px, ph, w] of pads)
                if (Math.abs(x - px) < w * 0.47 && prev >= ph && h <= ph) {
                    standing = h = ph;
                    vy = 0;
                }
            if (h <= 0) {
                standing = h = vy = 0;
            }
        }
        for (const a of items) {
            if (!a.s.visible) continue;
            a.s.y = -a.h + 18 + Math.sin(time * 3 + a.x) * 5;
            if (Math.abs(x - a.x) < 41 && a.h >= h - 12 && a.h < h + 106) {
                if (a.kind === 'heart' && hp === 3) continue;
                a.s.visible = false;
                if (a.kind === 'heart') hp++;
                else if (a.kind === 'gem') gems++;
                else carrots++;
                burst(a.x, -a.h, a.kind === 'gem' ? 0x71ffff : 0xffcb32);
                tone(a.kind === 'gem' ? 960 : 620, 1240);
                hud();
            }
        }
        for (const [i, f] of foes.entries()) {
            if (!f.s.visible) continue;
            const t = time * 1.6 + i * 3,
                ex = f.x + Math.sin(t) * (f.h ? 53 : 91),
                eh = f.h + (f.fly ? Math.sin(t * 2) * 31 : 0);
            f.s.position.set(ex, -eh - Math.abs(Math.sin(t * 4)) * 5);
            f.s.scale.x = Math.cos(t) > 0 ? -f.scale : f.scale;
            const dx = ex - x,
                dy = h - eh;
            const stomp = vy < 0 && prev >= eh + 61 && dy <= 61 && Math.abs(dx) < 55;
            if (stomp || (hit > 0 && dx * facing >= -30 && dx * facing < 131 && dy < 70 && dy > -108)) {
                if (stomp) vy = 550;
                f.s.visible = false;
                kills++;
                burst(ex, -36 - eh, 0xffca4e);
                tone(215, 50, 0.24);
            } else if (immune <= 0 && Math.abs(dx) < 46 && dy < 57 && dy > -90) {
                hp--;
                immune = 1.6;
                vy = 385;
                vx = -Math.sign(dx) * 550;
                standing = -1;
                burst(x, -h - 55, 0xff4b41);
                tone(180, 45, 0.4);
                hud();
                if (!hp) {
                    mode('lost');
                    return;
                }
            }
        }
        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.life -= dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += 890 * dt;
            if (p.life <= 0) particles.splice(i, 1);
        }
        if (x >= end - 18) mode('won');
        mixer.update(dt * (standing < 0 ? 0.18 : Math.abs(vx) / 335));
    }
    function draw(dt: number) {
        const W = app.screen.width,
            H = app.screen.height;
        const scale = Math.min(H / 720, Math.max(W / 540, H / 1350)),
            w = W / scale,
            b = H / scale,
            base = b * 0.76;
        cam += (clamp(x - w * 0.32, 0, Math.max(0, end + 175 - w)) - cam) * Math.min(1, dt * 8);
        lift += (Math.max(0, h - 225) - lift) * Math.min(1, dt * 6);
        root.scale.set(scale);
        sky.width = Math.max(w + 430, b * 2);
        sky.height = sky.width / 2;
        sky.position.set(
            sky.width / 2 - (sky.width - w) * (0.25 + (0.55 * cam) / end),
            b + (sky.height - b) * 0.42 + lift * 0.08,
        );
        trees.position.set(-cam * 0.62, base + lift * 0.65);
        world.position.set(-cam, base + lift);
        front.position.set(-cam * 1.24, base + lift * 1.15);
        actor.position.set(x, 14 - h);
        actor.visible = immune <= 0 || Math.floor(time * 12) % 3 !== 0;
        hero.scene.rotation.y = facing * (hit > 0 ? 1.48 : Math.abs(vx) > 20 ? 1.16 : 0.65);
        hero.scene.rotation.z = -facing * (hit > 0 ? 0.19 : vy * 0.00011);
        hero.scene.scale.y = 1 + 0.016 * Math.sin(time * 5);
        let floor = 0;
        for (const [px, ph, pw] of pads) if (Math.abs(x - px) < pw * 0.47 && h >= ph) floor = ph;
        shadow.position.set(x, -floor);
        shadow.alpha = 1 / (1 + (h - floor) * 0.018);
        effects.clear();
        if (hit > 0) {
            const angle = facing === 1 ? 0 : Math.PI;
            effects.arc(x, -h - 54, 96, angle - 1, angle + 1).stroke({ color: 0xffae19, width: 19, alpha: 0.7 });
            effects.arc(x, -h - 54, 98, angle - 1, angle + 1).stroke({ color: 0xfffadc, width: 7 });
        }
        for (const p of particles) effects.circle(p.x, p.y, Math.min(5, p.life * 21)).fill(p.color);
        motes.clear();
        for (let i = 0; i < 42; i++) {
            const mx = (((i * 193 - cam * 0.8 + time * 15) % w) + w) % w,
                my = ((i * 111) % base) + Math.sin(time + i) * 20;
            motes.circle(mx, my, 1 + (i % 3)).fill({ color: 0xffffb1, alpha: 0.4 + 0.35 * Math.sin(time * 2 + i) });
        }
        el('bar').style.width = (100 * x) / end + '%';
    }
    reset();
    app.ticker.add((t) => {
        const dt = Math.min(0.09, t.deltaMS / 1000);
        for (let left = dt; left > 0 && state === 'play'; left -= 1 / 120) step(Math.min(left, 1 / 120));
        draw(state === 'play' ? dt : 0);
    });
}
start().catch((e) => {
    console.error(e);
    el('summary').innerText = 'Грешка при зареждане • ' + e.message;
});
