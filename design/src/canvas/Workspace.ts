import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import * as clock from './clock';
import { toolTimeout } from './clock';
import { BehaviorSubject, Subject, type Observable } from 'rxjs';
import type { Stage } from '@app/core/Stage';
import type { Injector } from '@app/core/di/Injector';
import type { DesignStore } from '../model/DesignStore';
import { sceneFrameId, type DesignComment, type DesignDoc, type DesignScene } from '../model/types';
import { PAGES, entry as libraryEntry, pageOf, sceneEntry, type GoldKit, type LibraryEntry } from '../library';
import { Frame, TITLE_HEIGHT } from './Frame';
import { partChildren, partUnder, pathOf, type Part } from './parts';

/**
 * select: tap selects, drag only pans (nothing moves by accident) · move: dragging the selected part or a
 * frame's title moves it · play: the parts react like in the app · comment: tap pins a comment.
 */
export type Mode = 'select' | 'move' | 'play' | 'comment';

export interface Selection {
    frame: Frame;
    part: Part | null;
}

/** A tap in comment mode: where the new comment goes. */
export interface CommentSpot {
    frame: Frame;
    part: Part | null;
    x: number;
    y: number;
}

const GRID_WIDTH = 1700;
const GAP = 60;
/** Room between rows for the frame titles (they keep their screen size when zoomed out). */
const ROW_GAP = 110;
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 6;
const TAP_SLOP = 8;
const PIN_RADIUS = 13;
const SELECT_COLOR = 0x4f9dff;
/** Camera per page: `design.view.<page>`. */
const VIEW_KEY = 'design.view';

interface Pointer {
    x: number;
    y: number;
}

type Drag =
    | { kind: 'pan'; startX: number; startY: number; worldX: number; worldY: number }
    | { kind: 'part'; part: Part; frame: Frame; startX: number; startY: number; fromX: number; fromY: number }
    | { kind: 'frame'; frame: Frame; startX: number; startY: number; fromX: number; fromY: number }
    | { kind: 'pinch'; distance: number; zoom: number; midX: number; midY: number; worldX: number; worldY: number }
    | { kind: 'pass' };

/**
 * The canvas (like a Figma page): every library entry in its frame, grouped by level, on an
 * endless world you pan and zoom with fingers or mouse. Selection, moving parts and frames,
 * and comment pins live here; the panels talk to it through its observables and methods.
 */
export class Workspace {
    readonly frames: Frame[] = [];
    private readonly world = new Container({ label: 'world' });
    private readonly overlay = new Container({ label: 'design-overlay' });
    private readonly selectionBox = new Graphics();
    private readonly pins = new Container({ label: 'pins' });
    private readonly pointers = new Map<number, Pointer>();
    private drag: Drag | null = null;
    private moved = false;
    private readonly defaults = new Map<string, { x: number; y: number }>();

    private readonly selection = new BehaviorSubject<Selection | null>(null);
    private readonly modeState = new BehaviorSubject<Mode>('select');
    private readonly pageState = new BehaviorSubject<string>(PAGES[0].id);
    private readonly commentSpot = new Subject<CommentSpot>();
    private readonly pinTap = new Subject<DesignComment>();
    private readonly partMoved = new Subject<{ frame: Frame; part: Part }>();

    readonly selection$: Observable<Selection | null> = this.selection.asObservable();
    readonly mode$: Observable<Mode> = this.modeState.asObservable();
    /** The page shown (one package, or one game). */
    readonly page$: Observable<string> = this.pageState.asObservable();
    /** Comment mode: the user tapped a spot for a new comment. */
    readonly commentSpot$: Observable<CommentSpot> = this.commentSpot.asObservable();
    readonly pinTap$: Observable<DesignComment> = this.pinTap.asObservable();
    /** A part was dragged to a new place (already saved in the store). */
    readonly partMoved$: Observable<{ frame: Frame; part: Part }> = this.partMoved.asObservable();
    private readonly pausedState = new BehaviorSubject(false);
    /** ⏸: timers and animations of the page are frozen. */
    readonly paused$: Observable<boolean> = this.pausedState.asObservable();
    /**
     * The scene being edited while paused: the first edit on a paused game makes it; the parts
     * changed meanwhile go back to how they were on resume (the changes belong to the scene).
     */
    private session: { game: Frame; scene: DesignScene; originals: Map<Part, { x: number; y: number; settings: unknown }> } | null = null;
    /** The comment highlighted on the canvas (opened in the panel). */
    activeComment: string | null = null;
    showDone = false;

    constructor(
        private readonly stage: Stage,
        private readonly injector: Injector,
        private readonly store: DesignStore,
        entries: LibraryEntry[],
        private readonly gold: () => GoldKit | null,
    ) {
        this.overlay.addChild(this.selectionBox, this.pins);
        stage.root.addChild(this.world);
        stage.app.stage.addChild(this.overlay);
        for (const entry of entries) this.frames.push(new Frame(entry, injector, gold));
        for (const frame of this.frames) {
            frame.view.visible = false;
            this.world.addChild(frame.view);
        }
        this.listen(stage.canvas);
        stage.ticker.add(() => this.drawOverlay());
        store.changes$.subscribe((change) => {
            if (change.kind === 'history') void this.applyHistory(change.before, change.after);
            else if (change.kind === 'scenes' || change.kind === 'all') this.syncScenes();
        });
    }

    get mode(): Mode {
        return this.modeState.value;
    }

    get selected(): Selection | null {
        return this.selection.value;
    }

    get zoom(): number {
        return this.world.scale.x;
    }

    get page(): string {
        return this.pageState.value;
    }

    /** The frames of the page shown. */
    get pageFrames(): Frame[] {
        return this.frames.filter((f) => pageOf(f.entry) === this.page);
    }

    /**
     * Show one page: the frames of the other pages are taken down (a game stops running),
     * this page's frames are built one after the other (the phone stays responsive) and laid out.
     */
    async showPage(id: string, onProgress?: (done: number, total: number) => void, bottomInset = 0): Promise<void> {
        const page = PAGES.find((p) => p.id === id)?.id ?? PAGES[0].id;
        this.select(null);
        this.endSession();
        this.pageState.next(page);
        this.syncScenes();
        for (const frame of this.frames) {
            const shown = pageOf(frame.entry) === page;
            frame.view.visible = shown;
            if (!shown && frame.state !== 'empty') frame.dispose();
        }
        this.layoutGrid();
        const remembered = this.restoreCamera();
        if (!remembered) this.focusAll(bottomInset);
        const frames = this.pageFrames;
        let done = 0;
        for (const frame of frames) {
            if (this.page !== page) return;
            if (frame.state === 'empty') {
                await frame.build(this.store.partChanges(frame.entry.id));
                frame.setInteractive(this.mode === 'play');
                frame.setZoom(this.zoom);
            }
            onProgress?.(++done, frames.length);
            await new Promise<void>((resolve) => toolTimeout(resolve, 0));
        }
        if (this.page !== page) return;
        this.layoutGrid();
        if (!remembered) this.focusAll(bottomInset);
    }

    frame(id: string): Frame | null {
        return this.frames.find((f) => f.entry.id === id) ?? null;
    }

    /** Rebuild one frame (after resetting its changes), keeping the selection when the path still exists. */
    async rebuild(frame: Frame): Promise<void> {
        const path = this.selected?.frame === frame && this.selected.part ? pathOf(this.selected.part, frame.root) : null;
        await frame.build(this.store.partChanges(frame.entry.id));
        frame.setInteractive(this.mode === 'play');
        if (this.selected?.frame === frame) this.select(frame, path ? frame.part(path) : null);
    }

    setMode(mode: Mode): void {
        this.modeState.next(mode);
        for (const frame of this.frames) frame.setInteractive(mode === 'play');
    }

    select(frame: Frame | null, part: Part | null = null): void {
        this.selection.next(frame ? { frame, part } : null);
    }

    /** Frame positions from the store (after load or an agent's change). */
    placeFrames(): void {
        for (const frame of this.pageFrames) {
            const placed = this.store.current.frames[frame.entry.id] ?? this.defaults.get(frame.entry.id) ?? { x: 0, y: 0 };
            frame.view.position.set(placed.x, placed.y);
        }
    }

    // ---------------------------------------------------------------- pause and scenes

    get paused(): boolean {
        return this.pausedState.value;
    }

    /** ⏸ / ⏵: freeze or run the page; on resume the parts changed for a scene go back. */
    setPaused(on: boolean): void {
        if (on === this.paused) return;
        if (on) clock.pause();
        else {
            this.endSession();
            clock.resume();
        }
        this.pausedState.next(on);
    }

    /**
     * Where an edit on this frame belongs: normally the frame itself; on a paused game, a scene
     * of this moment (made with its picture on the first edit). Call it before changing the part;
     * `from` = the part's position before a drag.
     */
    editTarget(frame: Frame, part: Part | null, from?: { x: number; y: number }): string {
        if (!this.paused || frame.entry.level !== 'games' || frame.isScene) return frame.entry.id;
        if (this.session?.game !== frame) {
            this.endSession();
            const scene = this.store.addScene(frame.entry.id, frame.entry.name, frame.gameState(), '');
            this.session = { game: frame, scene, originals: new Map() };
            void this.capture(frame, scene.id);
        }
        if (part && !this.session.originals.has(part)) {
            this.session.originals.set(part, { x: from?.x ?? part.x, y: from?.y ?? part.y, settings: copyConfig(part.settings) });
        }
        return sceneFrameId(this.session.scene);
    }

    /** The key a frame's changes are read under now (the scene while one is being edited). */
    readKey(frame: Frame): string {
        return this.session?.game === frame ? sceneFrameId(this.session.scene) : frame.entry.id;
    }

    /** After an edit on a paused game: the scene's picture shows it. */
    afterEdit(frame: Frame): void {
        if (this.session?.game === frame) void this.capture(frame, this.session.scene.id);
    }

    /** Picture of a game frame as it is now → the scene. */
    private async capture(frame: Frame, sceneId: string): Promise<void> {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        const data = await this.stage.app.renderer.extract.base64({ target: frame.view, frame: new Rectangle(0, 0, frame.width, frame.height), format: 'webp', quality: 0.85, resolution: 1 });
        this.store.setSceneImage(sceneId, data);
        const sceneFrame = this.frame(sceneFrameId({ game: frame.entry.id, id: sceneId }));
        if (sceneFrame && sceneFrame.view.visible) await this.rebuild(sceneFrame);
    }

    /** Put back the parts changed for the scene (they belong to it, not to the game). */
    private endSession(): void {
        const session = this.session;
        this.session = null;
        if (!session) return;
        for (const [part, original] of session.originals) {
            if (part.destroyed) continue;
            try {
                part.configure(original.settings as never);
            } catch (error) {
                console.warn(error);
            }
            part.position.set(original.x, original.y);
        }
    }

    /** Scene frames follow the doc: new ones appear next to their game, deleted ones go. */
    private syncScenes(): void {
        const wanted = new Map(this.store.scenes().map((scene) => [sceneFrameId(scene), scene]));
        for (const frame of [...this.frames]) {
            if (!frame.isScene || wanted.has(frame.entry.id)) continue;
            frame.dispose();
            frame.view.destroy({ children: true });
            this.frames.splice(this.frames.indexOf(frame), 1);
            if (this.selected?.frame === frame) this.select(null);
        }
        let added = false;
        for (const [id, scene] of wanted) {
            if (this.frame(id)) continue;
            const game = libraryEntry(scene.game);
            if (!game) continue;
            const frame = new Frame(sceneEntry(scene, game), this.injector, this.gold);
            frame.setZoom(this.zoom);
            this.frames.splice(this.frames.lastIndexOf(this.frames.filter((f) => f.entry.id.startsWith(scene.game)).pop()!) + 1, 0, frame);
            this.world.addChild(frame.view);
            added = true;
        }
        for (const frame of this.frames) {
            const shown = pageOf(frame.entry) === this.page;
            frame.view.visible = shown;
            if (shown && frame.state === 'empty' && frame.isScene) void frame.build(this.store.partChanges(frame.entry.id));
        }
        if (added) this.layoutGrid();
    }

    /** Undo / redo: bring the canvas to the doc `after` (positions in place, other changes by a rebuild). */
    private async applyHistory(before: DesignDoc, after: DesignDoc): Promise<void> {
        if (this.session && !this.store.scene(this.session.scene.id)) this.endSession();
        this.syncScenes();
        this.placeFrames();
        for (const frame of this.pageFrames) {
            if (frame.isScene || frame.state === 'empty') continue;
            const key = this.readKey(frame);
            const was = before.changes[key] ?? {};
            const now = after.changes[key] ?? {};
            if (JSON.stringify(was) === JSON.stringify(now)) continue;
            const paths = new Set([...Object.keys(was), ...Object.keys(now)]);
            const configChanged = [...paths].some((p) => JSON.stringify(was[p]?.config) !== JSON.stringify(now[p]?.config));
            if (configChanged && key === frame.entry.id) {
                await this.rebuild(frame);
                continue;
            }
            for (const path of paths) {
                const part = frame.part(path);
                if (!part) continue;
                const position = now[path]?.position;
                const old = was[path]?.position;
                if (position) part.position.set(position.x, position.y);
                else if (old) part.position.set(old.fromX, old.fromY);
                if (key !== frame.entry.id && JSON.stringify(was[path]?.config) !== JSON.stringify(now[path]?.config)) {
                    const original = this.session?.originals.get(part);
                    if (original) part.configure(original.settings as never);
                    if (now[path]?.config) part.configure(now[path].config as never);
                }
            }
            this.afterEdit(frame);
        }
    }

    // ---------------------------------------------------------------- camera

    /** Zoom so the frame fills the screen (minus the panels). */
    focusFrame(frame: Frame, bottomInset = 0): void {
        const pad = 24;
        const w = this.stage.width - pad * 2;
        const h = this.stage.height - bottomInset - pad * 2 - TITLE_HEIGHT;
        const zoom = clamp(Math.min(w / frame.width, h / frame.height, 2), MIN_ZOOM, MAX_ZOOM);
        this.setCamera(zoom, this.stage.width / 2 - (frame.view.x + frame.width / 2) * zoom, pad + TITLE_HEIGHT + (h - frame.height * zoom) / 2 - frame.view.y * zoom);
    }

    /** Zoom so every frame is visible. */
    focusAll(bottomInset = 0): void {
        const b = this.pageBounds();
        if (!b) return;
        const w = this.stage.width - 32;
        const h = this.stage.height - bottomInset - 32;
        const zoom = clamp(Math.min(w / b.width, h / b.height), MIN_ZOOM, MAX_ZOOM);
        this.setCamera(zoom, (this.stage.width - b.width * zoom) / 2 - b.x * zoom, 16 + (h - b.height * zoom) / 2 - b.y * zoom);
    }

    /** The area of the page's frames (built or not), in world units. */
    private pageBounds(): { x: number; y: number; width: number; height: number } | null {
        const frames = this.pageFrames;
        if (!frames.length) return null;
        const left = Math.min(...frames.map((f) => f.view.x));
        const top = Math.min(...frames.map((f) => f.view.y)) - TITLE_HEIGHT;
        const right = Math.max(...frames.map((f) => f.view.x + this.frameSize(f).width));
        const bottom = Math.max(...frames.map((f) => f.view.y + this.frameSize(f).height));
        return { x: left, y: top, width: right - left, height: bottom - top };
    }

    /** A frame's size, or an estimate before it is built. */
    private frameSize(frame: Frame): { width: number; height: number } {
        if (frame.state !== 'empty') return { width: frame.width, height: frame.height };
        return frame.entry.level === 'games' ? { width: 390, height: 796 } : { width: 400, height: 330 };
    }

    /** Center a comment's pin on screen. */
    focusComment(comment: DesignComment, bottomInset = 0): void {
        const frame = this.frame(comment.frame);
        if (!frame) return;
        const zoom = Math.max(this.zoom, Math.min(1.2, (this.stage.width - 40) / frame.width));
        const x = frame.view.x + comment.x;
        const y = frame.view.y + comment.y;
        this.setCamera(zoom, this.stage.width / 2 - x * zoom, (this.stage.height - bottomInset) / 2 - y * zoom);
    }

    zoomBy(factor: number): void {
        this.zoomAt(this.stage.width / 2, this.stage.height / 2, this.zoom * factor);
    }

    /** Put back the camera of the last visit; false when there was none. */
    restoreCamera(): boolean {
        try {
            const saved = JSON.parse(localStorage.getItem(`${VIEW_KEY}.${this.page}`) ?? 'null') as { zoom: number; x: number; y: number } | null;
            if (!saved) return false;
            this.setCamera(saved.zoom, saved.x, saved.y);
            return true;
        } catch {
            return false;
        }
    }

    private setCamera(zoom: number, x: number, y: number): void {
        this.world.scale.set(zoom);
        this.world.position.set(x, y);
        for (const frame of this.frames) frame.setZoom(zoom);
        try {
            localStorage.setItem(`${VIEW_KEY}.${this.page}`, JSON.stringify({ zoom, x, y }));
        } catch {
            /* the camera is just not remembered */
        }
    }

    private zoomAt(screenX: number, screenY: number, zoom: number): void {
        const z = clamp(zoom, MIN_ZOOM, MAX_ZOOM);
        const wx = (screenX - this.world.x) / this.zoom;
        const wy = (screenY - this.world.y) / this.zoom;
        this.setCamera(z, screenX - wx * z, screenY - wy * z);
    }

    // ---------------------------------------------------------------- default layout

    /** The page's frames wrapped in rows (the page's name is in the top bar). Frames get their size when built, so this uses estimates first. */
    private layoutGrid(): void {
        let y = 0;
        let x = 0;
        let rowHeight = 0;
        for (const frame of this.pageFrames) {
            const { width: w, height: h } = this.frameSize(frame);
            if (x > 0 && x + w > GRID_WIDTH) {
                x = 0;
                y += rowHeight + ROW_GAP;
                rowHeight = 0;
            }
            this.defaults.set(frame.entry.id, { x, y });
            x += w + GAP;
            rowHeight = Math.max(rowHeight, h);
        }
        this.placeFrames();
    }

    // ---------------------------------------------------------------- input

    private listen(canvas: HTMLCanvasElement): void {
        canvas.style.touchAction = 'none';
        canvas.addEventListener('pointerdown', (e) => this.down(e));
        canvas.addEventListener('pointermove', (e) => this.move(e));
        canvas.addEventListener('pointerup', (e) => this.up(e));
        canvas.addEventListener('pointercancel', (e) => this.up(e, true));
        canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    }

    private point(e: PointerEvent | WheelEvent): Pointer {
        const r = this.stage.canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    private down(e: PointerEvent): void {
        const p = this.point(e);
        this.pointers.set(e.pointerId, p);
        if (this.pointers.size === 2) {
            const [a, b] = [...this.pointers.values()];
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            this.drag = { kind: 'pinch', distance: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom, midX: mid.x, midY: mid.y, worldX: this.world.x, worldY: this.world.y };
            this.moved = true;
            return;
        }
        if (this.pointers.size > 2) return;
        this.moved = false;
        this.drag = this.startDrag(p);
    }

    /** What a one-finger drag starting here does. */
    private startDrag(p: Pointer): Drag {
        const frame = this.frameAt(p, true);
        if (this.mode === 'play' && frame && this.insideFrame(frame, p)) return { kind: 'pass' };
        // only the move tool moves things; everywhere else a drag pans
        if (this.mode !== 'move') return { kind: 'pan', startX: p.x, startY: p.y, worldX: this.world.x, worldY: this.world.y };
        if (frame && !this.insideFrame(frame, p)) return { kind: 'frame', frame, startX: p.x, startY: p.y, fromX: frame.view.x, fromY: frame.view.y };
        const sel = this.selected;
        if (sel?.part && sel.part.parent && this.contains(sel.part, p)) {
            return { kind: 'part', part: sel.part, frame: sel.frame, startX: p.x, startY: p.y, fromX: sel.part.x, fromY: sel.part.y };
        }
        return { kind: 'pan', startX: p.x, startY: p.y, worldX: this.world.x, worldY: this.world.y };
    }

    private move(e: PointerEvent): void {
        if (!this.pointers.has(e.pointerId)) return;
        const p = this.point(e);
        this.pointers.set(e.pointerId, p);
        const drag = this.drag;
        if (!drag || drag.kind === 'pass') return;
        if (drag.kind === 'pinch') {
            if (this.pointers.size < 2) return;
            const [a, b] = [...this.pointers.values()];
            const zoom = clamp((drag.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(drag.distance, 1), MIN_ZOOM, MAX_ZOOM);
            const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const wx = (drag.midX - drag.worldX) / drag.zoom;
            const wy = (drag.midY - drag.worldY) / drag.zoom;
            this.setCamera(zoom, mid.x - wx * zoom, mid.y - wy * zoom);
            return;
        }
        const dx = p.x - drag.startX;
        const dy = p.y - drag.startY;
        if (!this.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
        this.moved = true;
        if (drag.kind === 'pan') this.setCamera(this.zoom, drag.worldX + dx, drag.worldY + dy);
        else if (drag.kind === 'frame') drag.frame.view.position.set(Math.round(drag.fromX + dx / this.zoom), Math.round(drag.fromY + dy / this.zoom));
        else if (drag.kind === 'part') {
            const parent = drag.part.parent!;
            const a = parent.toLocal({ x: drag.startX, y: drag.startY });
            const b = parent.toLocal(p);
            drag.part.position.set(Math.round(drag.fromX + b.x - a.x), Math.round(drag.fromY + b.y - a.y));
        }
    }

    private up(e: PointerEvent, cancelled = false): void {
        const p = this.pointers.get(e.pointerId);
        this.pointers.delete(e.pointerId);
        const drag = this.drag;
        if (this.pointers.size > 0) {
            // pinch → one finger left: continue as a pan from here
            const [rest] = [...this.pointers.values()];
            if (drag?.kind === 'pinch') this.drag = { kind: 'pan', startX: rest.x, startY: rest.y, worldX: this.world.x, worldY: this.world.y };
            return;
        }
        this.drag = null;
        if (!drag || !p || cancelled) return;
        if (drag.kind === 'frame' && this.moved) this.store.setFrame(drag.frame.entry.id, { x: drag.frame.view.x, y: drag.frame.view.y });
        if (drag.kind === 'part' && this.moved) {
            const path = pathOf(drag.part, drag.frame.root);
            const key = this.editTarget(drag.frame, drag.part, { x: drag.fromX, y: drag.fromY });
            this.store.changePosition(key, path, String(drag.part.label), { x: drag.part.x, y: drag.part.y, fromX: drag.fromX, fromY: drag.fromY });
            this.afterEdit(drag.frame);
            this.partMoved.next({ frame: drag.frame, part: drag.part });
        }
        if (!this.moved && drag.kind !== 'pass') this.tap(p);
    }

    private wheel(e: WheelEvent): void {
        e.preventDefault();
        const p = this.point(e);
        if (e.ctrlKey || e.metaKey) this.zoomAt(p.x, p.y, this.zoom * Math.exp(-e.deltaY * 0.01));
        else this.setCamera(this.zoom, this.world.x - e.deltaX, this.world.y - e.deltaY);
    }

    /** Tap: a pin opens its comment; comment mode places one; edit mode selects (again = one level deeper). */
    private tap(p: Pointer): void {
        const pin = this.pinAt(p);
        if (pin) {
            this.pinTap.next(pin);
            return;
        }
        const frame = this.frameAt(p, true);
        if (!frame) {
            if (this.mode === 'select' || this.mode === 'move') this.select(null);
            return;
        }
        if (!this.insideFrame(frame, p)) {
            this.select(frame, null);
            return;
        }
        const part = this.pickPart(frame, p);
        if (this.mode === 'comment') {
            const local = frame.view.toLocal(p);
            this.commentSpot.next({ frame, part, x: local.x, y: local.y });
            return;
        }
        this.select(frame, part);
    }

    /**
     * Figma-like picking: the first tap picks a top-level part; tapping inside the selected part
     * picks its child under the finger (or keeps it when there is none).
     */
    private pickPart(frame: Frame, p: Pointer): Part | null {
        const sel = this.selected;
        if (sel?.frame === frame && sel.part && this.contains(sel.part, p)) {
            return partUnder(partChildren(sel.part), p.x, p.y) ?? sel.part;
        }
        if (sel?.frame === frame && sel.part) {
            // a sibling of the selection (same parent) before going back to the top
            const parent = sel.part.parent;
            const siblings = parent ? partChildren(parent) : [];
            const sibling = partUnder(siblings, p.x, p.y);
            if (sibling) return sibling;
        }
        return partUnder(partChildren(frame.root), p.x, p.y);
    }

    private contains(part: Part, p: Pointer): boolean {
        const b = part.getBounds();
        return p.x >= b.x && p.x <= b.x + b.width && p.y >= b.y && p.y <= b.y + b.height;
    }

    /** The frame under a screen point; `withTitle` also counts its title strip. */
    private frameAt(p: Pointer, withTitle: boolean): Frame | null {
        const frames = this.pageFrames;
        for (let i = frames.length - 1; i >= 0; i--) {
            const f = frames[i];
            const x = (p.x - this.world.x) / this.zoom - f.view.x;
            const y = (p.y - this.world.y) / this.zoom - f.view.y;
            const top = withTitle ? -TITLE_HEIGHT / this.zoom : 0;
            if (x >= 0 && x <= Math.max(f.width, withTitle && y < 0 ? f.title.width : 0) && y >= top && y <= f.height) return f;
        }
        return null;
    }

    private insideFrame(frame: Frame, p: Pointer): boolean {
        const y = (p.y - this.world.y) / this.zoom - frame.view.y;
        const x = (p.x - this.world.x) / this.zoom - frame.view.x;
        return y >= 0 && x >= 0 && x <= frame.width && y <= frame.height;
    }

    // ---------------------------------------------------------------- overlay

    private pinSpots: { comment: DesignComment; x: number; y: number }[] = [];

    private pinAt(p: Pointer): DesignComment | null {
        for (let i = this.pinSpots.length - 1; i >= 0; i--) {
            const s = this.pinSpots[i];
            if (Math.hypot(p.x - s.x, p.y - (s.y - PIN_RADIUS)) <= PIN_RADIUS + 6) return s.comment;
        }
        return null;
    }

    /** Selection outline and comment pins, in screen space (same size at any zoom). */
    private drawOverlay(): void {
        const g = this.selectionBox.clear();
        const sel = this.selected;
        if (sel) {
            const f = sel.frame;
            const fx = this.world.x + f.view.x * this.zoom;
            const fy = this.world.y + f.view.y * this.zoom;
            g.rect(fx, fy, f.width * this.zoom, f.height * this.zoom).stroke({ color: SELECT_COLOR, width: sel.part ? 1 : 2, alpha: sel.part ? 0.5 : 1 });
            if (sel.part && !sel.part.destroyed) {
                const b = sel.part.getBounds();
                g.rect(b.x, b.y, b.width, b.height).stroke({ color: SELECT_COLOR, width: 2 });
                for (const [cx, cy] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) g.rect(cx - 3, cy - 3, 6, 6).fill(0xffffff).stroke({ color: SELECT_COLOR, width: 1 });
            }
        }
        this.drawPins();
    }

    /** Where a comment's pin is in its frame: on its part (it follows the part as the game moves it), else where it was put. */
    private pinSpot(frame: Frame, c: DesignComment): { x: number; y: number } {
        if (!c.anchor || !c.target || frame.isScene) return c;
        const part = frame.part(c.target);
        if (!part || part.destroyed || !part.visible) return c;
        const b = part.getBounds();
        const corner = frame.view.toLocal({ x: b.x, y: b.y });
        return { x: corner.x + c.anchor.dx, y: corner.y + c.anchor.dy };
    }

    /** The anchor of a new comment on `part`: the spot relative to the part's top-left corner. */
    anchorFor(frame: Frame, part: Part | null, x: number, y: number): { dx: number; dy: number } | undefined {
        if (!part || frame.isScene) return undefined;
        const b = part.getBounds();
        const corner = frame.view.toLocal({ x: b.x, y: b.y });
        return { dx: x - corner.x, dy: y - corner.y };
    }

    private drawPins(): void {
        const shown = new Set(this.pageFrames.map((f) => f.entry.id));
        const comments = this.store.current.comments.filter((c) => shown.has(c.frame) && (this.showDone || c.status === 'open' || c.id === this.activeComment));
        while (this.pins.children.length < comments.length) this.pins.addChild(makePin());
        this.pinSpots = [];
        this.pins.children.forEach((pin, i) => {
            const c = comments[i];
            const frame = c && this.frame(c.frame);
            pin.visible = !!frame;
            if (!c || !frame) return;
            const spot = this.pinSpot(frame, c);
            const x = this.world.x + (frame.view.x + spot.x) * this.zoom;
            const y = this.world.y + (frame.view.y + spot.y) * this.zoom;
            pin.position.set(x, y);
            const label = pin.children[1] as Text;
            const number = String(this.store.current.comments.indexOf(c) + 1);
            if (label.text !== number) label.text = number;
            const look = c.id === this.activeComment ? 'active' : c.status;
            if ((pin as Container & { look?: string }).look !== look) {
                (pin as Container & { look?: string }).look = look;
                drawPinShape(pin.children[0] as Graphics, look === 'active' ? 0x4f9dff : look === 'done' ? 0x4caf72 : 0xf0b429);
            }
            this.pinSpots.push({ comment: c, x, y });
        });
    }
}

function makePin(): Container {
    const pin = new Container({ label: 'pin' });
    const shape = new Graphics();
    const label = new Text({ text: '', style: { fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: '700', fill: 0x111111 } });
    label.anchor.set(0.5);
    label.position.set(0, -PIN_RADIUS - 2);
    pin.addChild(shape, label);
    return pin;
}

/** A round pin with a point at the bottom (the spot the comment is about). */
function drawPinShape(g: Graphics, color: number): void {
    g.clear()
        .moveTo(0, 0)
        .lineTo(-6, -PIN_RADIUS + 2)
        .lineTo(6, -PIN_RADIUS + 2)
        .closePath()
        .fill(color)
        .circle(0, -PIN_RADIUS - 2, PIN_RADIUS)
        .fill(color)
        .stroke({ color: 0x111111, width: 1.5, alpha: 0.6 });
}

function clamp(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

/** A copy of a config to put back later: plain objects and arrays copied, textures and functions kept as they are. */
function copyConfig(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(copyConfig);
    if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, copyConfig(v)]));
    }
    return value;
}
