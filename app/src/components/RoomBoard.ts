import { Container, Graphics, Rectangle, type FederatedPointerEvent, Texture } from 'pixi.js';
import { ease, tween, type Settings } from '../elements';
import { Component, type ComponentContext } from './base/Component';
import { pieceSprite } from './base/boardPicture';

export type RoomDir = 'up' | 'down' | 'left' | 'right';

export interface RoomBoardConfig {
    /** The box the room is fitted and centred into, px. */
    maxWidth: number;
    maxHeight: number;
    /** The largest square, px. */
    maxCell: number;
    /** Ms a worker step / a push takes. */
    stepMs: number;
    assets: {
        back: number;
        wall: number;
        wallEdge: number;
        floor: number;
        goal: number;
        crate: number;
        crateEdge: number;
        crateDone: number;
        worker: number;
        /** Pictures (asset aliases); missing ones are drawn. */
        wallImage: string | null;
        floorImage: string | null;
        goalImage: string | null;
        crateImage: string | null;
        crateDoneImage: string | null;
        workerImage: string | null;
        motionImage: string | null;
    };
}

export interface RoomBoardCommands {
    /** A room: its size, walls and goals (the actors come with `setActors`). */
    setRoom: { width: number; height: number; walls: boolean[]; goals: number[] };
    /** Where the worker and the crates are; `path` = the worker's squares on the way (a walk). One crate that moved slides. */
    setActors: { player: number; crates: number[]; path?: number[] };
    /** A light shake of the worker (a move into a wall). */
    bump: RoomDir;
    setInteractive: boolean;
}

export interface RoomBoardOutput {
    tap: number;
    /** A finger slid this way. */
    swipe: RoomDir;
    pushFinished: void;
}

const DEFAULTS: RoomBoardConfig = {
    maxWidth: 360,
    maxHeight: 360,
    maxCell: 52,
    stepMs: 210,
    assets: {
        back: 0x14100c,
        wall: 0x5a4632,
        wallEdge: 0x2b1d12,
        floor: 0xcdb88e,
        goal: 0xc0392b,
        crate: 0x9b6a35,
        crateEdge: 0x4a2f14,
        crateDone: 0xe2b85a,
        worker: 0x2f6fd0,
        wallImage: null,
        floorImage: null,
        goalImage: null,
        crateImage: null,
        crateDoneImage: null,
        workerImage: null,
        motionImage: null,
    },
};

/**
 * A warehouse room (Бутни сандъците): walls, floor, goal marks, crates (gold when on a goal) and the worker,
 * fitted into a fixed box. The worker hops along its path, a pushed crate slides; taps give the square, a
 * slide of the finger gives its direction. Origin = top-left.
 */
export class RoomBoard extends Component<RoomBoardConfig, RoomBoardCommands, RoomBoardOutput> {
    private readonly floorLayer = new Container({ label: 'room' });
    private readonly cratesLayer = new Container({ label: 'crates' });
    private readonly workerView = new Container({ label: 'worker' });
    private room = { width: 1, height: 1, walls: [false], goals: [] as number[] };
    private crates = new Map<number, Container>();
    private player = -1;
    private motion?: ReturnType<typeof tween>;
    private poses: Container[] = [];
    private down: { x: number; y: number } | null = null;
    private tapsOn = true;

    constructor(settings?: Settings<RoomBoardConfig>, context?: ComponentContext) {
        super('RoomBoard', DEFAULTS, settings, context);
        this.addChild(this.floorLayer, this.cratesLayer, this.workerView);
        this.eventMode = 'static';
        this.on('pointerdown', (e: FederatedPointerEvent) => (this.down = this.tapsOn ? { x: e.global.x, y: e.global.y } : null));
        this.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
        this.on('pointerupoutside', (e: FederatedPointerEvent) => this.onUp(e));
        this.onCommand('setRoom', (room) => {
            this.room = { ...room, walls: [...room.walls], goals: [...room.goals] };
            this.player = -1;
            this.render();
        });
        this.onCommand('setActors', (a) => this.place(a.player, a.crates, a.path));
        this.onCommand('bump', (dir) => this.bump(dir));
        this.onCommand('setInteractive', (on) => (this.tapsOn = on));
        this.render();
    }

    get layoutWidth(): number {
        return this.config.maxWidth;
    }

    get layoutHeight(): number {
        return this.config.maxHeight;
    }

    private get cell(): number {
        const { maxWidth, maxHeight, maxCell } = this.config;
        return Math.floor(Math.min(maxCell, (maxWidth - 14) / this.room.width, (maxHeight - 20) / this.room.height));
    }

    /** The room's top-left inside the box. */
    private get corner(): { x: number; y: number } {
        const c = this.cell;
        return { x: (this.config.maxWidth - this.room.width * c) / 2, y: (this.config.maxHeight - this.room.height * c) / 2 };
    }

    private centre(i: number): { x: number; y: number } {
        const c = this.cell;
        const o = this.corner;
        return { x: o.x + (i % this.room.width) * c + c / 2, y: o.y + Math.floor(i / this.room.width) * c + c / 2 };
    }

    protected render(): void {
        const { assets } = this.config;
        const c = this.cell;
        for (const child of this.floorLayer.removeChildren()) child.destroy({ children: true });
        const g = new Graphics();
        this.floorLayer.addChild(g);
        const { width, walls, goals } = this.room;
        const o = this.corner;
        this.motion?.stop();
        this.motion = undefined;
        // A one-block shell follows the floor, leaving the warehouse visible in cutouts.
        const cells = walls.flatMap((wall, i) => {
            const col = i % width;
            const visible = !wall || walls[i - width] === false || walls[i + width] === false
                || (col > 0 && !walls[i - 1]) || (col < width - 1 && !walls[i + 1]);
            return visible ? [i] : [];
        });
        // Paint each bevel pass across the whole silhouette so neighbours share a rim.
        for (const [pad, drop, color] of [[6, 4, 0x241527], [5, 3, 0x855020], [5, 0, 0xffdc85], [3, 0, 0xb37129], [2, 0, 0x131827]]) {
            for (const i of cells) {
                const { x, y } = this.centre(i);
                const size = c + 2 * pad;
                g.roundRect(x - size / 2, y - size / 2 + drop, size, size, pad + 2).fill(color);
            }
        }
        const shade = new Graphics();
        for (const i of cells) {
            const x = o.x + (i % width) * c;
            const y = o.y + Math.floor(i / width) * c;
            if (walls[i]) {
                const picture = this.loadedTexture(assets.wallImage);
                if (picture) this.floorLayer.addChild(this.tile(picture, x, y, c));
                else g.rect(x, y, c, c).fill(assets.wall).rect(x + 2, y + 2, c - 4, c - 4).stroke({ color: assets.wallEdge, width: 1.5, alpha: 0.6 });
                continue;
            }
            const floor = this.loadedTexture(assets.floorImage);
            if (floor) this.floorLayer.addChild(this.tile(floor, x, y, c));
            else g.rect(x, y, c, c).fill(assets.floor).stroke({ color: 0x000000, width: 0.6, alpha: 0.12 });
            shade.rect(x, y, c, c).stroke({ color: 0x683010, width: 1, alpha: 0.45 });
            if (walls[i - width]) shade.rect(x, y, c, c * 0.1).fill({ color: 0x361808, alpha: 0.24 });
            if (walls[i - 1]) shade.rect(x, y, c * 0.06, c).fill({ color: 0x361808, alpha: 0.16 });
        }
        this.floorLayer.addChild(shade);
        for (const i of goals) {
            const { x, y } = this.centre(i);
            const picture = this.loadedTexture(assets.goalImage);
            if (picture) this.floorLayer.addChild(Object.assign(pieceSprite(picture, c * 0.7), { x, y }));
            else this.floorLayer.addChild(new Graphics().circle(x, y, c * 0.22).stroke({ color: assets.goal, width: 3 }).circle(x, y, c * 0.08).fill(assets.goal));
        }
        this.hitArea = new Rectangle(0, 0, this.layoutWidth, this.layoutHeight);
        for (const v of this.crates.values()) v.destroy({ children: true });
        this.crates.clear();
        this.drawWorker();
    }

    private tile(texture: Texture, x: number, y: number, c: number): Container {
        const s = pieceSprite(texture, c, c);
        s.position.set(x + c / 2, y + c / 2);
        return s;
    }

    private drawCrate(view: Container, done: boolean): void {
        const { assets } = this.config;
        const c = this.cell * 0.84;
        for (const child of view.removeChildren()) child.destroy();
        const picture = this.loadedTexture(done ? assets.crateDoneImage : assets.crateImage);
        view.addChild(new Graphics().roundRect(-c / 2 + 2, -c / 2 + 3, c, c, 4).fill({ color: 0x000000, alpha: 0.35 }));
        if (picture) {
            view.addChild(pieceSprite(picture, c, c));
            return;
        }
        const g = new Graphics().roundRect(-c / 2, -c / 2, c, c, 4).fill(done ? assets.crateDone : assets.crate).stroke({ color: assets.crateEdge, width: 2 });
        const k = c * 0.18;
        g.rect(-c / 2 + k, -c / 2 + k, c - 2 * k, c - 2 * k).stroke({ color: assets.crateEdge, width: 1.5, alpha: 0.7 });
        g.moveTo(-c / 2 + k, -c / 2 + k).lineTo(c / 2 - k, c / 2 - k).moveTo(c / 2 - k, -c / 2 + k).lineTo(-c / 2 + k, c / 2 - k).stroke({ color: assets.crateEdge, width: 1.5, alpha: 0.7 });
        view.addChild(g);
    }

    private drawWorker(): void {
        const { assets } = this.config;
        const r = this.cell * 0.36;
        for (const child of this.workerView.removeChildren()) child.destroy();
        this.workerView.addChild(new Graphics().ellipse(1, r * 0.9, r * 0.8, r * 0.3).fill({ color: 0x000000, alpha: 0.3 }));
        this.poses = [];
        const sheet = this.loadedTexture(assets.motionImage);
        if (sheet) {
            const size = sheet.width / 3;
            for (let i = 0; i < 9; i++) {
                const frame = new Rectangle(sheet.frame.x + (i % 3) * size, sheet.frame.y + Math.floor(i / 3) * size, size, size);
                const pose = pieceSprite(new Texture({ source: sheet.source, frame }), this.cell);
                pose.visible = false;
                this.poses.push(this.workerView.addChild(pose));
            }
        }
        const picture = this.loadedTexture(assets.workerImage);
        if (picture) {
            this.workerView.addChild(pieceSprite(picture, this.cell * 0.97));
            return;
        }
        const g = new Graphics().circle(0, 0, r).fill(assets.worker).stroke({ color: 0x0b1a3a, width: 2 });
        g.circle(-r * 0.3, -r * 0.15, r * 0.14).fill(0xffffff).circle(r * 0.3, -r * 0.15, r * 0.14).fill(0xffffff);
        g.circle(-r * 0.3, -r * 0.12, r * 0.07).fill(0x111111).circle(r * 0.3, -r * 0.12, r * 0.07).fill(0x111111);
        g.arc(0, r * 0.15, r * 0.35, 0.2 * Math.PI, 0.8 * Math.PI).stroke({ color: 0xffffff, width: 2 });
        this.workerView.addChild(g);
    }

    private pose(index = -1, mirror = false): void {
        for (const [i, sprite] of this.poses.entries()) {
            sprite.visible = i === index;
            if (sprite.visible) sprite.scale.x = Math.abs(sprite.scale.x) * (mirror ? -1 : 1);
        }
        this.workerView.children[this.workerView.children.length - 1].visible = !this.poses[index];
    }

    private place(player: number, crates: number[], path?: number[]): void {
        const start = this.player;
        const gone = [...this.crates.keys()].filter((p) => !crates.includes(p));
        const come = crates.filter((p) => !this.crates.has(p));
        if (start === player && !gone.length && !come.length) return;
        this.motion?.stop();
        this.motion = undefined;
        this.player = player;
        this.pose();
        const push = start >= 0 && gone.length === 1 && come.length === 1 && gone[0] === player;
        this.setChildIndex(this.workerView, push && player - start === this.room.width ? 1 : 2);
        for (const p of gone) {
            this.crates.get(p)?.destroy({ children: true });
            this.crates.delete(p);
        }
        for (const p of crates) {
            const view = this.crates.get(p) ?? this.cratesLayer.addChild(new Container());
            this.crates.set(p, view);
            const cell = push && p === come[0] ? player : p;
            this.drawCrate(view, this.room.goals.includes(cell));
            view.position.copyFrom(this.centre(cell));
        }
        const route = path?.[0] === start && path[path.length - 1] === player ? path : [start, player];
        if (start < 0 || start === player || (!path && !push && Math.hypot(this.centre(start).x - this.centre(player).x, this.centre(start).y - this.centre(player).y) > this.cell)) {
            this.workerView.position.copyFrom(this.centre(player));
            return;
        }

        // A single clock keeps hands and box together, including on the winning push.
        const steps = route.length - 1;
        const clock = { progress: 0 };
        const frame = () => {
            if (this.destroyed) return;
            const i = Math.min(steps - 1, Math.floor(clock.progress));
            const t = clock.progress - i;
            const from = this.centre(route[i]);
            const to = this.centre(route[i + 1]);
            const dx = to.x - from.x;
            const dy = to.y - from.y;
            const pressing = push && i === steps - 1;
            const row = dx ? 0 : dy > 0 ? 3 : 6;
            this.pose(row + (pressing ? 2 : Number(t >= 0.5)), dx < 0);
            const move = pressing ? ease.inOutQuad(Math.max(0, (t - 0.2) / 0.8)) : t;
            const lean = pressing ? Math.min(1, t * 5, (1 - t) * 7) * (dy > 0 ? 0.35 : 0.13) : 0;
            const lift = pressing ? 0 : Math.abs(Math.sin(t * Math.PI * 2)) * this.cell * 0.07;
            this.workerView.position.set(from.x + dx * (move + lean), from.y + dy * (move + lean) - lift);
            if (pressing) this.crates.get(come[0])?.position.set(to.x + dx * move, to.y + dy * move);
        };
        frame();
        const motion = tween(clock, { progress: steps }, (steps + (push ? 0.8 : 0)) * this.config.stepMs, ease.linear, frame);
        this.motion = motion;
        void motion.done.then(() => {
            if (this.destroyed || this.motion !== motion) return;
            this.motion = undefined;
            this.pose();
            this.setChildIndex(this.workerView, 2);
            if (push) this.drawCrate(this.crates.get(come[0])!, this.room.goals.includes(come[0]));
            if (push) this.notify('pushFinished');
        });
    }

    private bump(dir: RoomDir): void {
        if (this.motion) return;
        const home = this.centre(this.player);
        const clock = { t: 0 };
        const motion = tween(clock, { t: 1 }, 140, ease.linear, () => {
            const d = this.cell * 0.12 * Math.sin(clock.t * Math.PI);
            this.workerView.position.set(home.x + (dir === 'left' ? -d : dir === 'right' ? d : 0), home.y + (dir === 'up' ? -d : dir === 'down' ? d : 0));
        });
        this.motion = motion;
        void motion.done.then(() => {
            if (this.motion === motion) this.motion = undefined;
        });
    }

    private onUp(e: FederatedPointerEvent): void {
        const down = this.down;
        this.down = null;
        if (!down || !this.tapsOn) return;
        const dx = e.global.x - down.x;
        const dy = e.global.y - down.y;
        const scale = this.worldTransform.a || 1;
        if (Math.hypot(dx, dy) > this.cell * 0.45 * scale) {
            this.notify('swipe', Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
            return;
        }
        const p = this.toLocal(e.global);
        const o = this.corner;
        const c = Math.floor((p.x - o.x) / this.cell);
        const r = Math.floor((p.y - o.y) / this.cell);
        if (c >= 0 && c < this.room.width && r >= 0 && r < this.room.height) this.notify('tap', r * this.room.width + c);
    }
}
