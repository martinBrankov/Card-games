import { Container, Graphics, Rectangle, type FederatedPointerEvent, type Texture } from 'pixi.js';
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
}

const DEFAULTS: RoomBoardConfig = {
    maxWidth: 360,
    maxHeight: 360,
    maxCell: 52,
    stepMs: 110,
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
        return Math.floor(Math.min(maxCell, maxWidth / this.room.width, maxHeight / this.room.height));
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
        const { width, height, walls, goals } = this.room;
        const o = this.corner;
        // the floor inside: squares reached from no wall are floor only when the room says so (every non-wall square)
        for (let i = 0; i < width * height; i++) {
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
        }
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
        const picture = this.loadedTexture(assets.workerImage);
        if (picture) {
            this.workerView.addChild(pieceSprite(picture, r * 2.3, r * 2.3));
            return;
        }
        const g = new Graphics().circle(0, 0, r).fill(assets.worker).stroke({ color: 0x0b1a3a, width: 2 });
        g.circle(-r * 0.3, -r * 0.15, r * 0.14).fill(0xffffff).circle(r * 0.3, -r * 0.15, r * 0.14).fill(0xffffff);
        g.circle(-r * 0.3, -r * 0.12, r * 0.07).fill(0x111111).circle(r * 0.3, -r * 0.12, r * 0.07).fill(0x111111);
        g.arc(0, r * 0.15, r * 0.35, 0.2 * Math.PI, 0.8 * Math.PI).stroke({ color: 0xffffff, width: 2 });
        this.workerView.addChild(g);
    }

    /** The worker hops along the path; the one crate that changed slides with the last step. */
    private place(player: number, crates: number[], path?: number[]): void {
        const { stepMs } = this.config;
        const goals = new Set(this.room.goals);
        const before = [...this.crates.keys()];
        const gone = before.filter((p) => !crates.includes(p));
        const come = crates.filter((p) => !this.crates.has(p));
        const first = this.player < 0;
        if (gone.length === 1 && come.length === 1 && !first) {
            const view = this.crates.get(gone[0]) as Container;
            this.crates.delete(gone[0]);
            this.crates.set(come[0], view);
            const { x, y } = this.centre(come[0]);
            const steps = path && path.length > 1 ? path.length - 1 : 1;
            setTimeout(() => {
                if (view.destroyed) return;
                void tween(view, { x, y }, stepMs, ease.inOutQuad).done.then(() => !view.destroyed && this.drawCrate(view, goals.has(come[0])));
            }, (steps - 1) * stepMs);
        } else if (gone.length || come.length) {
            for (const p of gone) {
                this.crates.get(p)?.destroy({ children: true });
                this.crates.delete(p);
            }
            for (const p of come) {
                const view = new Container();
                this.drawCrate(view, goals.has(p));
                const { x, y } = this.centre(p);
                view.position.set(x, y);
                this.cratesLayer.addChild(view);
                this.crates.set(p, view);
            }
        }
        for (const [p, view] of this.crates) if (!come.includes(p) || first) this.drawCrate(view, goals.has(p));
        const target = this.centre(player);
        const hops = !first && path && path.length > 1 ? path.slice(1) : [player];
        if (first || this.player === player) this.workerView.position.set(target.x, target.y);
        else {
            let chain = Promise.resolve();
            for (const sq of hops) {
                const { x, y } = this.centre(sq);
                chain = chain.then(() => tween(this.workerView, { x, y }, stepMs, ease.inOutQuad).done);
            }
        }
        this.player = player;
    }

    private bump(dir: RoomDir): void {
        const d = this.cell * 0.12;
        const dx = dir === 'left' ? -d : dir === 'right' ? d : 0;
        const dy = dir === 'up' ? -d : dir === 'down' ? d : 0;
        const home = this.centre(this.player);
        // back to where the worker stands by then (a move right after a bump must not be undone)
        void tween(this.workerView, { x: home.x + dx, y: home.y + dy }, 60, ease.outQuad).done.then(() => {
            const now = this.centre(this.player);
            return tween(this.workerView, { x: now.x, y: now.y }, 80, ease.inQuad).done;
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
