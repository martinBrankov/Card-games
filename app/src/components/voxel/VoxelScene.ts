import * as T from 'three';
import { Skyline } from './Skyline';
import { parallaxOffset } from '../parallax';
import { CHUNK, chunksOf, meshChunk } from './mesher';
import type { VoxelCell, VoxelFigure, VoxelFrame, VoxelPalette, VoxelSize } from './types';

/**
 * The 3D picture of `VoxelView` (three.js, loaded lazily): the block world in chunks of 16³ with pixel-sharp atlas
 * tiles, the player as a figure of boxes, the cells the buttons act on, the goal block with a marker (a beam once
 * lit), drifting clouds and a sky that turns from day to sunset. A third-person camera follows the player and moves
 * in front of blocks that would hide them. It draws into its own canvas; the view copies that into Pixi.
 */

const SKY = [
    [0, 0x8fd0ff],
    [0.55, 0x9bd6ff],
    [0.8, 0xffb27a],
    [1, 0x5a4a8a],
] as const;
const TINT = [
    [0, 0xffffff],
    [0.6, 0xffffff],
    [0.85, 0xffd8b8],
    [1, 0xb7a6d8],
] as const;
const CAMERA = { distance: 6.4, height: 3.3, look: 1.35 };
/** Camera places tried in turn when a block hides the player: [share of the distance, share of the height]. */
const LIFTS = [[1, 1], [0.92, 1.5], [0.8, 2.05], [0.66, 2.6], [0.5, 3]] as const;
const FOLLOW = 12;
const CLOUDS = 14;

/** A colour along stops [share, colour]. */
function along(stops: readonly (readonly [number, number])[], t: number): T.Color {
    for (let i = 1; i < stops.length; i++) {
        if (t > stops[i][0]) continue;
        const [a, ca] = stops[i - 1];
        const [b, cb] = stops[i];
        return new T.Color(ca).lerp(new T.Color(cb), (t - a) / (b - a || 1));
    }
    return new T.Color(stops[stops.length - 1][1]);
}

/** Flat colour tiles, a little speckled: the atlas when the pack has no picture. */
function plainAtlas(palette: VoxelPalette): HTMLCanvasElement {
    const tile = 16;
    const canvas = document.createElement('canvas');
    canvas.width = palette.columns * tile;
    canvas.height = palette.rows * tile;
    const c = canvas.getContext('2d')!;
    const colors = new Map<number, number>();
    for (const look of Object.values(palette.blocks)) for (const t of [look.top, look.side, look.bottom]) if (!colors.has(t)) colors.set(t, look.color);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [index, color] of colors) {
        const x0 = (index % palette.columns) * tile;
        const y0 = Math.floor(index / palette.columns) * tile;
        for (let y = 0; y < tile; y++)
            for (let x = 0; x < tile; x++) {
                const k = 0.86 + rand() * 0.2;
                const r = Math.min(255, ((color >> 16) & 255) * k);
                const g = Math.min(255, ((color >> 8) & 255) * k);
                const b = Math.min(255, (color & 255) * k);
                c.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
                c.fillRect(x0 + x, y0 + y, 1, 1);
            }
    }
    return canvas;
}

/**
 * The pack's picture drawn into a canvas: Pixi loads pictures as ImageBitmaps, which three.js does not flip, so the
 * rows of the atlas would come upside down.
 */
function copy(image: CanvasImageSource): HTMLCanvasElement {
    const size = image as { width: number | SVGAnimatedLength; height: number | SVGAnimatedLength };
    const canvas = document.createElement('canvas');
    canvas.width = Number(size.width) || 64;
    canvas.height = Number(size.height) || 64;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    return canvas;
}

/** The player: boxes for legs, body, arms, head with goggles, a pick in the right hand. */
class Figure {
    readonly group = new T.Group();
    private readonly legs: T.Object3D[] = [];
    private readonly arms: T.Object3D[] = [];
    private readonly tool = new T.Group();
    constructor() {
        const mat = (color: number) => new T.MeshLambertMaterial({ color });
        const box = (w: number, h: number, d: number, color: number, x: number, y: number, z: number, parent: T.Object3D = this.group) => {
            const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat(color));
            mesh.position.set(x, y, z);
            parent.add(mesh);
            return mesh;
        };
        const joint = (x: number, y: number, parent: T.Object3D = this.group) => {
            const pivot = new T.Group();
            pivot.position.set(x, y, 0);
            parent.add(pivot);
            return pivot;
        };
        for (const side of [-1, 1]) {
            const hip = joint(side * 0.13, 0.72);
            box(0.22, 0.72, 0.24, 0x3c4a6b, 0, -0.36, 0, hip);
            box(0.24, 0.14, 0.3, 0x5b3b22, 0, -0.66, -0.03, hip);
            this.legs.push(hip);
        }
        box(0.5, 0.62, 0.3, 0x1f8a8a, 0, 1.03, 0);
        // The camera follows from behind. Keep the satchel and scarf readable at phone scale.
        box(0.34, 0.39, 0.16, 0x734127, 0, 1.02, 0.21);
        box(0.36, 0.15, 0.19, 0xb86b32, 0, 1.14, 0.22);
        box(0.08, 0.09, 0.03, 0xffc457, 0, 1.07, 0.33);
        box(0.56, 0.13, 0.46, 0xff711c, 0, 1.33, 0);
        box(0.16, 0.39, 0.08, 0xff6415, -0.21, 1.22, 0.28).rotation.z = -0.39;
        box(0.16, 0.09, 0.085, 0xffac2a, -0.28, 1.05, 0.28).rotation.z = -0.39;
        for (const side of [-1, 1]) {
            const shoulder = joint(side * 0.33, 1.28);
            box(0.18, 0.6, 0.2, 0x1f8a8a, 0, -0.27, 0, shoulder);
            box(0.18, 0.14, 0.2, 0xe8b48a, 0, -0.62, 0, shoulder);
            this.arms.push(shoulder);
        }
        const head = box(0.46, 0.46, 0.44, 0xe8b48a, 0, 1.6, 0);
        box(0.48, 0.14, 0.46, 0x6b3f1f, 0, 0.2, 0, head);
        box(0.48, 0.29, 0.14, 0x532c1a, 0, 0.015, 0.17, head);
        box(0.5, 0.07, 0.49, 0x39251d, 0, 0.04, 0, head);
        for (const side of [-1, 1]) {
            box(0.1, 0.12, 0.13, 0x79421d, side * 0.16, -0.11, 0.17, head);
            box(0.17, 0.135, 0.06, 0xe9a238, side * 0.09, 0.04, -0.24, head);
        }
        for (const side of [-1, 1]) box(0.12, 0.08, 0.04, 0x7fe6ff, side * 0.09, 0.04, -0.28, head);
        // the pick: a handle and a head, held in the right hand
        box(0.06, 0.6, 0.06, 0x7a5230, 0, 0, 0, this.tool);
        box(0.42, 0.08, 0.08, 0x9aa7b4, 0, 0.27, 0, this.tool);
        this.tool.position.set(0, -0.66, -0.22);
        this.tool.rotation.x = Math.PI / 2;
        this.arms[1].add(this.tool);
    }
    pose(p: VoxelFigure, x: number, y: number, z: number) {
        this.group.position.set(x, y, z);
        this.group.rotation.y = -p.yaw;
        const step = Math.sin(p.walk * 2.2) * 0.62;
        this.legs[0].rotation.x = step;
        this.legs[1].rotation.x = -step;
        this.arms[0].rotation.x = -step * 0.8;
        // a swing of the pick: up and down once per 0.28 s
        const swing = p.swing > 0 ? Math.sin((1 - p.swing / 0.28) * Math.PI) : 0;
        this.arms[1].rotation.x = swing > 0 ? 0.6 + swing * 1.4 : step * 0.8;
    }
}

export class VoxelScene {
    private readonly renderer = new T.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    readonly canvas = this.renderer.domElement;
    private readonly scene = new T.Scene();
    private readonly camera = new T.PerspectiveCamera(60, 1, 0.1, 224);
    private readonly material: T.MeshBasicMaterial;
    private readonly atlas: T.Texture;
    private readonly chunks = new Map<string, T.Mesh>();
    private readonly figure = new Figure();
    private readonly digBox = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.02, 1.02, 1.02)), new T.LineBasicMaterial({ color: 0xffe066 }));
    private readonly crack = new T.Mesh(new T.BoxGeometry(1.03, 1.03, 1.03), new T.MeshBasicMaterial({ color: 0x1a1208, transparent: true, opacity: 0, depthWrite: false }));
    private readonly ghost = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false }));
    private readonly ghostEdges = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1.01, 1.01, 1.01)), new T.LineBasicMaterial({ color: 0xffffff }));
    private readonly marker = new T.Mesh(new T.OctahedronGeometry(0.42), new T.MeshBasicMaterial({ color: 0xffd34d }));
    private readonly beam = new T.Mesh(
        new T.CylinderGeometry(0.42, 0.42, 60, 16, 1, true),
        new T.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.45, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
    );
    private readonly clouds = new T.Group();
    private readonly skyline = new Skyline(this.scene);
    private readonly banks: { cloud: T.Group; anchor: T.Vector3; factor: number }[] = [];
    private readonly fog = new T.Fog(0x8fd0ff, 34, 96);
    private grid: Uint8Array | null = null;
    private size: VoxelSize | null = null;
    private aspect = 1;
    private time = 0;
    private seen = new T.Vector3();
    private eye = new T.Vector3();
    private placed = false;

    constructor(private readonly palette: VoxelPalette, atlas: CanvasImageSource | null) {
        const source = atlas ? copy(atlas) : plainAtlas(palette);
        this.atlas = new T.Texture(source);
        this.atlas.magFilter = T.NearestFilter;
        this.atlas.minFilter = T.NearestFilter;
        this.atlas.generateMipmaps = false;
        this.atlas.colorSpace = T.SRGBColorSpace;
        this.atlas.needsUpdate = true;
        this.material = new T.MeshBasicMaterial({ map: this.atlas, vertexColors: true });
        this.scene.fog = this.fog;
        const sun = new T.DirectionalLight(0xffffff, 1.6);
        sun.position.set(-0.4, 1, 0.3);
        this.scene.add(new T.HemisphereLight(0xffffff, 0x8899aa, 1.5), sun, this.figure.group, this.digBox, this.crack, this.ghost, this.ghostEdges, this.marker, this.beam, this.clouds);
        this.crack.renderOrder = this.ghost.renderOrder = 2;
        this.beam.visible = false;
    }

    resize(w: number, h: number) {
        this.aspect = w / h;
        this.camera.aspect = this.aspect;
        this.camera.fov = this.aspect < 0.75 ? 70 : 58;
        this.camera.updateProjectionMatrix();
        const ratio = Math.min(window.devicePixelRatio || 1, 2, 1600 / Math.max(w, h));
        this.renderer.setSize(Math.max(1, Math.round(w * ratio)), Math.max(1, Math.round(h * ratio)), false);
    }

    draw(frame: VoxelFrame, dt: number) {
        this.time += dt;
        this.world(frame);
        this.sky(frame.hud.day);
        const p = frame.player;
        // Follow the player smoothly (a step up of one block glides instead of jumping).
        const target = new T.Vector3(p.x, p.y, p.z);
        if (!this.placed || this.seen.distanceTo(target) > 4) this.seen.copy(target);
        else this.seen.lerp(target, 1 - Math.exp(-FOLLOW * dt));
        this.figure.pose(p, this.seen.x, this.seen.y, this.seen.z);
        this.cells(frame);
        this.goal(frame);
        this.follow(frame, dt);
        this.camera.updateMatrixWorld();
        this.skyline.update(this.camera, this.fog.color);
        this.drift(dt);
        this.placed = true;
        this.renderer.render(this.scene, this.camera);
    }

    /** Builds the chunks at the first frame, then rebuilds only those a changed cell touches. */
    private world(frame: VoxelFrame) {
        if (frame.grid === this.grid) return;
        const { size, grid } = frame;
        const dirty = new Set<string>();
        if (!this.grid || !this.size || this.grid.length !== grid.length) {
            for (let cx = 0; cx * CHUNK < size.w; cx++)
                for (let cy = 0; cy * CHUNK < size.h; cy++) for (let cz = 0; cz * CHUNK < size.d; cz++) dirty.add(`${cx},${cy},${cz}`);
            if (!this.grid) this.makeClouds(size);
        } else {
            for (let i = 0; i < grid.length; i++) {
                if (grid[i] === this.grid[i]) continue;
                const x = i % size.w;
                const z = Math.floor(i / size.w) % size.d;
                const y = Math.floor(i / (size.w * size.d));
                for (const c of chunksOf(size, x, y, z)) dirty.add(c.join(','));
            }
        }
        this.grid = grid;
        this.size = size;
        const image = this.atlas.image as { width?: number } | undefined;
        const inset = image?.width ? 0.5 / image.width : 0.001;
        for (const key of dirty) {
            const [cx, cy, cz] = key.split(',').map(Number);
            const mesh = meshChunk(size, grid, this.palette, cx, cy, cz, inset);
            const old = this.chunks.get(key);
            if (old) {
                old.geometry.dispose();
                this.scene.remove(old);
                this.chunks.delete(key);
            }
            if (!mesh.indices.length) continue;
            const geometry = new T.BufferGeometry();
            geometry.setAttribute('position', new T.BufferAttribute(mesh.positions, 3));
            geometry.setAttribute('uv', new T.BufferAttribute(mesh.uvs, 2));
            geometry.setAttribute('color', new T.BufferAttribute(mesh.colors, 3));
            geometry.setIndex(new T.BufferAttribute(mesh.indices, 1));
            geometry.computeBoundingSphere();
            const chunk = new T.Mesh(geometry, this.material);
            this.chunks.set(key, chunk);
            this.scene.add(chunk);
        }
    }

    private sky(day: number) {
        const color = along(SKY, Math.min(1, Math.max(0, day)));
        this.scene.background = color;
        this.fog.color.copy(color);
        this.material.color.copy(along(TINT, day));
    }

    /** The block the dig button works on (its outline, darker as the digging goes on), the cell a block would fill. */
    private cells(frame: VoxelFrame) {
        const at = (object: T.Object3D, cell: VoxelCell | null) => {
            object.visible = !!cell;
            if (cell) object.position.set(cell.x + 0.5, cell.y + 0.5, cell.z + 0.5);
        };
        at(this.digBox, frame.dig);
        at(this.crack, frame.dig);
        (this.crack.material as T.MeshBasicMaterial).opacity = frame.dig ? frame.digProgress * 0.55 : 0;
        at(this.ghost, frame.place);
        at(this.ghostEdges, frame.place);
        if (frame.place) (this.ghost.material as T.MeshBasicMaterial).opacity = 0.14 + 0.07 * Math.sin(this.time * 6);
    }

    /** A turning gold marker over the goal until it is lit, then a beam of light. */
    private goal(frame: VoxelFrame) {
        const g = frame.goal;
        this.marker.visible = !frame.goalLit;
        this.marker.position.set(g.x + 0.5, g.y + 2.2 + 0.25 * Math.sin(this.time * 2.5), g.z + 0.5);
        this.marker.rotation.y = this.time * 1.8;
        this.beam.visible = frame.goalLit;
        this.beam.position.set(g.x + 0.5, g.y + 30.5, g.z + 0.5);
        if (frame.goalLit) (this.beam.material as T.MeshBasicMaterial).opacity = 0.35 + 0.12 * Math.sin(this.time * 3);
    }

    private makeClouds(size: VoxelSize) {
        const material = new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
        let seed = 11;
        const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
        for (let i = 0; i < CLOUDS; i++) {
            const cloud = new T.Group();
            const parts = 3 + Math.floor(rand() * 3);
            for (let k = 0; k < parts; k++) {
                const part = new T.Mesh(new T.BoxGeometry(3 + rand() * 4, 1, 2 + rand() * 3), material);
                part.position.set(k * 2.4 - parts, rand() * 0.4, (rand() - 0.5) * 2.5);
                cloud.add(part);
            }
            const low = i % 3 !== 0;
            cloud.position.set(rand() * (size.w + 40) - 20, low ? 3 + rand() * 6 : 27 + rand() * 6, rand() * (size.d + 30) - 15);
            this.clouds.add(cloud);
            this.banks.push({ cloud, anchor: cloud.position.clone(), factor: low ? -0.13 : 0.08 });
        }
    }

    private drift(dt: number) {
        if (!this.size) return;
        for (const { cloud, anchor, factor } of this.banks) {
            anchor.x += dt * 0.6;
            if (anchor.x > this.size.w + 105) anchor.x = -105;
            parallaxOffset(this.camera, anchor, factor, cloud.position).add(anchor);
        }
    }

    /**
     * Behind and above the player along the view. A block in the way (a tree, a wall) lifts the camera higher, so it
     * looks down past it; only when every height is blocked it comes closer, and then the figure is hidden.
     */
    private follow(frame: VoxelFrame, dt: number) {
        const v = frame.view;
        const portrait = this.aspect < 0.75 ? 1.12 : 1;
        const head = new T.Vector3(this.seen.x, this.seen.y + 1.5, this.seen.z);
        const at = (far: number, up: number) => new T.Vector3(
            this.seen.x - Math.sin(v) * CAMERA.distance * portrait * far,
            this.seen.y + CAMERA.height * portrait * up,
            this.seen.z + Math.cos(v) * CAMERA.distance * portrait * far,
        );
        let wanted = LIFTS.map(([far, up]) => at(far, up)).find((p) => this.clear(head, p) >= 1);
        if (!wanted) {
            wanted = at(1, 1);
            wanted.lerpVectors(head, wanted, Math.max(0.15, this.clear(head, wanted)));
        }
        if (!this.placed) this.eye.copy(wanted);
        else this.eye.lerp(wanted, 1 - Math.exp(-10 * dt));
        this.camera.position.copy(this.eye);
        this.figure.group.visible = this.eye.distanceTo(head) > 1.7;
        this.camera.lookAt(this.seen.x + Math.sin(v) * 1.2, this.seen.y + CAMERA.look, this.seen.z - Math.cos(v) * 1.2);
    }

    /** The share of the way from `from` to `to` that is free of blocks (minus a little room). */
    private clear(from: T.Vector3, to: T.Vector3): number {
        if (!this.grid || !this.size) return 1;
        const { w, h, d } = this.size;
        const steps = 48;
        for (let i = 1; i <= steps; i++) {
            const t = i / steps;
            const x = Math.floor(from.x + (to.x - from.x) * t);
            const y = Math.floor(from.y + (to.y - from.y) * t);
            const z = Math.floor(from.z + (to.z - from.z) * t);
            if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) continue;
            if (this.grid[(y * d + z) * w + x]) return Math.max(0, t - 0.12);
        }
        return 1;
    }

    destroy() {
        this.scene.traverse((object) => {
            if (object instanceof T.Mesh || object instanceof T.LineSegments) {
                object.geometry.dispose();
                if (object instanceof T.InstancedMesh) object.dispose();
                for (const m of Array.isArray(object.material) ? object.material : [object.material]) m.dispose();
            }
        });
        this.atlas.dispose();
        this.material.dispose();
        this.chunks.clear();
        this.renderer.dispose();
        this.renderer.forceContextLoss();
    }
}
