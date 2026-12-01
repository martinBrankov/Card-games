import { BehaviorSubject, Subject, type Observable } from 'rxjs';
import { ConflictError, getToken, readFile, writeBinary, writeFile } from './github';
import { emptyDoc, normalizeDoc, sceneFrameId, type CommentReply, type DesignComment, type DesignDoc, type DesignScene, type FramePlacement, type PartChange } from './types';

/**
 * Unsaved edits in this browser. The number goes up when every browser must drop its old draft
 * (2: Martin asked to put everything back where it was after trying the move tool).
 */
const DRAFT_KEY = 'design.draft.2';
const OLD_DRAFT_KEYS = ['design.draft'];
const STATIC_URL = 'data/design.json';
const MAX_SAVE_TRIES = 3;
const MAX_HISTORY = 100;
const SCENE_DIR = 'design/data/';

export type SaveState = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: Date } | { kind: 'error'; message: string };

/** What changed, so views redraw only what they need. */
export type DocChange =
    | { kind: 'frames' }
    | { kind: 'part'; frame: string; path: string }
    | { kind: 'comments' }
    | { kind: 'scenes' }
    | { kind: 'all' }
    /** Undo / redo: the whole doc changed from `before` to `after`. */
    | { kind: 'history'; before: DesignDoc; after: DesignDoc };

/**
 * Holds the design document: loads it (GitHub with a token, else the deployed copy),
 * changes it, keeps unsaved edits as a draft in this browser, and saves it as one commit.
 * On a save conflict (an agent changed the file meanwhile) it merges three-way and retries.
 */
export class DesignStore {
    private doc: DesignDoc = emptyDoc();
    /** The version last read from / written to the repo (base of the three-way merge). */
    private base: DesignDoc = emptyDoc();
    private readonly changed = new Subject<DocChange>();
    private readonly dirtyState = new BehaviorSubject(false);
    private readonly saveState = new BehaviorSubject<SaveState>({ kind: 'idle' });
    /** The doc as it was after the last change (what an undo goes back to). */
    private lastSnapshot: DesignDoc = emptyDoc();
    private readonly undoStack: DesignDoc[] = [];
    private readonly redoStack: DesignDoc[] = [];
    private readonly historyState = new BehaviorSubject({ undo: false, redo: false });
    /** Whether undo / redo can do something. */
    readonly history$ = this.historyState.asObservable();

    readonly changes$: Observable<DocChange> = this.changed.asObservable();
    readonly dirty$: Observable<boolean> = this.dirtyState.asObservable();
    readonly save$: Observable<SaveState> = this.saveState.asObservable();
    /** Where the doc came from: 'github' (fresh) or 'site' (the deployed copy, may be minutes old). */
    source: 'github' | 'site' | 'none' = 'none';
    /** Why GitHub could not be read with the token (shown to the user), or null. */
    loadError: string | null = null;

    get current(): Readonly<DesignDoc> {
        return this.doc;
    }

    get isDirty(): boolean {
        return this.dirtyState.value;
    }

    /** Load the doc, then put back a draft that was not saved. */
    async load(): Promise<void> {
        const token = getToken();
        let loaded: DesignDoc | null = null;
        if (token) {
            try {
                const file = await readFile(token);
                loaded = file ? normalizeDoc(JSON.parse(file.text)) : emptyDoc();
                this.source = 'github';
            } catch (error) {
                console.warn('GitHub read failed, using the site copy', error);
                this.loadError = (error as Error).message;
            }
        }
        if (!loaded) {
            const response = await fetch(`${STATIC_URL}?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
            loaded = response?.ok ? normalizeDoc(await response.json()) : emptyDoc();
            this.source = 'site';
        }
        this.base = clone(loaded);
        this.doc = clone(loaded);
        // unsaved edits go on top of what is in the repo now: only what was changed since the
        // version the draft started from (an agent's replies made meanwhile stay)
        const draft = readDraft();
        if (draft) this.doc = merge(draft.base, draft.doc, this.base);
        this.lastSnapshot = clone(this.doc);
        this.updateDirty();
        this.changed.next({ kind: 'all' });
    }

    // ---------------------------------------------------------------- frames

    setFrame(id: string, placement: FramePlacement | null): void {
        if (placement) this.doc.frames[id] = { x: Math.round(placement.x), y: Math.round(placement.y) };
        else delete this.doc.frames[id];
        this.touch({ kind: 'frames' });
    }

    // ---------------------------------------------------------------- part changes

    partChange(frame: string, path: string): PartChange | null {
        return this.doc.changes[frame]?.[path] ?? null;
    }

    partChanges(frame: string): Record<string, PartChange> {
        return this.doc.changes[frame] ?? {};
    }

    /** Merge config settings into a part's change. */
    changeConfig(frame: string, path: string, label: string, partial: Record<string, unknown>): void {
        const change = this.ensureChange(frame, path, label);
        change.config = deepMerge(change.config ?? {}, partial);
        this.touch({ kind: 'part', frame, path });
    }

    changePosition(frame: string, path: string, label: string, position: NonNullable<PartChange['position']>): void {
        const change = this.ensureChange(frame, path, label);
        const from = change.position ? { fromX: change.position.fromX, fromY: change.position.fromY } : { fromX: position.fromX, fromY: position.fromY };
        change.position = { x: round(position.x), y: round(position.y), ...from };
        this.touch({ kind: 'part', frame, path });
    }

    /** Forget every change of a part (it goes back to what the code does). */
    resetPart(frame: string, path: string): void {
        const changes = this.doc.changes[frame];
        if (!changes?.[path]) return;
        delete changes[path];
        if (!Object.keys(changes).length) delete this.doc.changes[frame];
        this.touch({ kind: 'part', frame, path });
    }

    private ensureChange(frame: string, path: string, label: string): PartChange {
        const changes = (this.doc.changes[frame] ??= {});
        const change = (changes[path] ??= { label, updatedAt: now() });
        change.label = label;
        change.updatedAt = now();
        return change;
    }

    // ---------------------------------------------------------------- comments

    comments(frame?: string): DesignComment[] {
        return frame ? this.doc.comments.filter((c) => c.frame === frame) : this.doc.comments;
    }

    comment(id: string): DesignComment | null {
        return this.doc.comments.find((c) => c.id === id) ?? null;
    }

    addComment(input: Pick<DesignComment, 'frame' | 'target' | 'targetLabel' | 'x' | 'y' | 'text' | 'anchor'> & { author: string }): DesignComment {
        const at = now();
        const { anchor, ...rest } = input;
        const comment: DesignComment = { id: newId(), status: 'open', createdAt: at, updatedAt: at, replies: [], ...rest, x: round(input.x), y: round(input.y) };
        if (anchor) comment.anchor = { dx: round(anchor.dx), dy: round(anchor.dy) };
        this.doc.comments.push(comment);
        this.touch({ kind: 'comments' });
        return comment;
    }

    updateComment(id: string, patch: Partial<Pick<DesignComment, 'text' | 'status' | 'x' | 'y'>>): void {
        const comment = this.comment(id);
        if (!comment) return;
        Object.assign(comment, patch, { updatedAt: now() });
        this.touch({ kind: 'comments' });
    }

    reply(id: string, reply: Omit<CommentReply, 'at'>): void {
        const comment = this.comment(id);
        if (!comment) return;
        comment.replies.push({ ...reply, at: now() });
        comment.updatedAt = now();
        this.touch({ kind: 'comments' });
    }

    deleteComment(id: string): void {
        this.doc.comments = this.doc.comments.filter((c) => c.id !== id);
        this.touch({ kind: 'comments' });
    }

    // ---------------------------------------------------------------- scenes

    scenes(game?: string): DesignScene[] {
        return game ? this.doc.scenes.filter((s) => s.game === game) : this.doc.scenes;
    }

    scene(id: string): DesignScene | null {
        return this.doc.scenes.find((s) => s.id === id) ?? null;
    }

    /** A new paused moment of a game; returns it (its frame id is `sceneFrameId(scene)`). */
    addScene(game: string, gameName: string, state: DesignScene['state'], imageData: string): DesignScene {
        const number = this.doc.scenes.filter((s) => s.game === game).length + 1;
        const scene: DesignScene = { id: `s${Date.now().toString(36)}`, game, name: `${gameName} · сцена ${number}`, createdAt: now(), imageData, state };
        this.doc.scenes.push(scene);
        this.touch({ kind: 'scenes' });
        return scene;
    }

    /** New picture of a scene (after an edit while paused). Not an undo step. */
    setSceneImage(id: string, imageData: string): void {
        const scene = this.scene(id);
        if (!scene) return;
        scene.imageData = imageData;
        const snap = this.lastSnapshot.scenes.find((s) => s.id === id);
        if (snap) snap.imageData = imageData;
        writeDraft(this.doc, this.base);
        this.updateDirty();
        this.changed.next({ kind: 'scenes' });
    }

    /** Remove a scene with its changes and comments. */
    deleteScene(id: string): void {
        const scene = this.scene(id);
        if (!scene) return;
        const frame = sceneFrameId(scene);
        this.doc.scenes = this.doc.scenes.filter((s) => s.id !== id);
        delete this.doc.changes[frame];
        delete this.doc.frames[frame];
        this.doc.comments = this.doc.comments.filter((c) => c.frame !== frame);
        this.touch({ kind: 'all' });
    }

    // ---------------------------------------------------------------- undo / redo

    get canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    get canRedo(): boolean {
        return this.redoStack.length > 0;
    }

    /** Go back one change (moves, settings, comments, scenes, frame moves). */
    undo(): boolean {
        return this.step(this.undoStack, this.redoStack);
    }

    redo(): boolean {
        return this.step(this.redoStack, this.undoStack);
    }

    private step(from: DesignDoc[], to: DesignDoc[]): boolean {
        const target = from.pop();
        if (!target) return false;
        const before = clone(this.doc);
        to.push(before);
        // scene pictures are not history: keep the newest one
        for (const scene of target.scenes) scene.imageData = this.scene(scene.id)?.imageData ?? scene.imageData;
        this.doc = target;
        this.lastSnapshot = clone(target);
        writeDraft(this.doc, this.base);
        this.updateDirty();
        this.updateHistory();
        this.changed.next({ kind: 'history', before, after: clone(target) });
        return true;
    }

    private updateHistory(): void {
        this.historyState.next({ undo: this.canUndo, redo: this.canRedo });
    }

    // ---------------------------------------------------------------- saving

    /** Commit the doc to the repo. Needs a token. */
    async save(summary: string): Promise<void> {
        const token = getToken();
        if (!token) throw new Error('Няма GitHub токен (⚙).');
        this.saveState.next({ kind: 'saving' });
        try {
            await this.uploadScenePictures(token);
            for (let attempt = 1; ; attempt++) {
                const remote = await readFile(token);
                const remoteDoc = remote ? normalizeDoc(JSON.parse(remote.text)) : emptyDoc();
                const mine = merge(this.base, this.doc, remoteDoc);
                mine.updatedAt = now();
                const text = `${JSON.stringify(mine, null, 2)}\n`;
                try {
                    await writeFile(token, text, remote?.sha ?? null, `Design: ${summary}`);
                } catch (error) {
                    if (error instanceof ConflictError && attempt < MAX_SAVE_TRIES) continue;
                    throw error;
                }
                this.base = clone(mine);
                this.doc = clone(mine);
                this.lastSnapshot = clone(mine);
                this.source = 'github';
                clearDraft();
                this.updateDirty();
                this.changed.next({ kind: 'all' });
                this.saveState.next({ kind: 'saved', at: new Date() });
                return;
            }
        } catch (error) {
            this.saveState.next({ kind: 'error', message: (error as Error).message });
            throw error;
        }
    }

    /** Commit the pictures of new scenes (`design/data/scenes/<id>.webp`), then keep only their path. */
    private async uploadScenePictures(token: string): Promise<void> {
        for (const scene of this.doc.scenes) {
            if (!scene.imageData) continue;
            const path = `scenes/${scene.id}.webp`;
            await writeBinary(token, SCENE_DIR + path, scene.imageData.split(',')[1] ?? '', `Design: picture of ${scene.name}`);
            scene.image = path;
            delete scene.imageData;
            const snap = this.lastSnapshot.scenes.find((s) => s.id === scene.id);
            if (snap) Object.assign(snap, { image: path, imageData: undefined });
        }
    }

    /** Drop the unsaved edits. */
    discard(): void {
        this.doc = clone(this.base);
        this.lastSnapshot = clone(this.doc);
        clearDraft();
        this.updateDirty();
        this.changed.next({ kind: 'all' });
    }

    /** Short description of the unsaved edits, for the commit message. */
    summary(): string {
        const parts: string[] = [];
        const changed = countChanged(this.base.changes, this.doc.changes);
        const comments = this.doc.comments.filter((c) => !same(c, this.base.comments.find((b) => b.id === c.id))).length;
        const frames = Object.keys({ ...this.base.frames, ...this.doc.frames }).filter((k) => !same(this.base.frames[k], this.doc.frames[k])).length;
        if (changed) parts.push(`${changed} part change(s)`);
        if (comments) parts.push(`${comments} comment(s)`);
        if (frames) parts.push(`${frames} frame move(s)`);
        const scenes = this.doc.scenes.filter((sc) => !this.base.scenes.some((b) => b.id === sc.id)).length;
        if (scenes) parts.push(`${scenes} scene(s)`);
        return parts.join(', ') || 'update';
    }

    private touch(change: DocChange): void {
        this.undoStack.push(this.lastSnapshot);
        if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
        this.redoStack.length = 0;
        this.lastSnapshot = clone(this.doc);
        this.updateHistory();
        this.doc.updatedAt = now();
        writeDraft(this.doc, this.base);
        this.updateDirty();
        this.changed.next(change);
    }

    private updateDirty(): void {
        const dirty = !same(stripTime(this.doc), stripTime(this.base));
        if (dirty !== this.dirtyState.value) this.dirtyState.next(dirty);
        if (!dirty) clearDraft();
    }
}

// ---------------------------------------------------------------- merge

/**
 * Three-way merge of the docs: for every frame placement, part change and comment,
 * take mine if I changed it since `base`, else theirs (an agent may have answered a comment).
 */
export function merge(base: DesignDoc, mine: DesignDoc, theirs: DesignDoc): DesignDoc {
    const frames = mergeRecords(base.frames, mine.frames, theirs.frames);
    const changes: DesignDoc['changes'] = {};
    for (const frame of new Set([...Object.keys(base.changes), ...Object.keys(mine.changes), ...Object.keys(theirs.changes)])) {
        const merged = mergeRecords(base.changes[frame] ?? {}, mine.changes[frame] ?? {}, theirs.changes[frame] ?? {});
        if (Object.keys(merged).length) changes[frame] = merged;
    }
    const byId = (list: DesignComment[]) => Object.fromEntries(list.map((c) => [c.id, c]));
    const comments = mergeRecords(byId(base.comments), byId(mine.comments), byId(theirs.comments));
    const order = [...theirs.comments, ...mine.comments].map((c) => c.id);
    const sorted = Object.values(comments).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const scenes = Object.values(mergeRecords(byIdScene(base.scenes), byIdScene(mine.scenes), byIdScene(theirs.scenes)));
    return { version: 1, updatedAt: mine.updatedAt, frames, changes, comments: clone(sorted), scenes };
}

function byIdScene(list: DesignScene[]): Record<string, DesignScene> {
    return Object.fromEntries(list.map((s) => [s.id, s]));
}

function mergeRecords<T>(base: Record<string, T>, mine: Record<string, T>, theirs: Record<string, T>): Record<string, T> {
    const out: Record<string, T> = {};
    for (const key of new Set([...Object.keys(base), ...Object.keys(mine), ...Object.keys(theirs)])) {
        const value = same(mine[key], base[key]) ? theirs[key] : mine[key];
        if (value !== undefined) out[key] = clone(value);
    }
    return out;
}

function countChanged(base: DesignDoc['changes'], mine: DesignDoc['changes']): number {
    let n = 0;
    for (const frame of new Set([...Object.keys(base), ...Object.keys(mine)])) {
        for (const path of new Set([...Object.keys(base[frame] ?? {}), ...Object.keys(mine[frame] ?? {})])) if (!same(base[frame]?.[path], mine[frame]?.[path])) n++;
    }
    return n;
}

// ---------------------------------------------------------------- helpers

/** Deep merge of plain objects; arrays and values replace. */
export function deepMerge(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = { ...target };
    for (const [key, value] of Object.entries(source)) {
        const old = out[key];
        out[key] = isPlain(value) && isPlain(old) ? deepMerge(old, value) : clone(value);
    }
    return out;
}

function isPlain(value: unknown): value is Record<string, unknown> {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}

function stripTime(doc: DesignDoc): Omit<DesignDoc, 'updatedAt'> {
    const { updatedAt: _ignored, ...rest } = doc;
    return rest;
}

function same(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

function clone<T>(value: T): T {
    return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function round(v: number): number {
    return Math.round(v * 10) / 10;
}

function now(): string {
    return new Date().toISOString();
}

function newId(): string {
    return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** The unsaved doc and the repo version it started from (a draft without one is from an old tool and is dropped). */
function readDraft(): { doc: DesignDoc; base: DesignDoc } | null {
    try {
        for (const key of OLD_DRAFT_KEYS) localStorage.removeItem(key);
        const text = localStorage.getItem(DRAFT_KEY);
        const saved = text ? (JSON.parse(text) as { doc?: unknown; base?: unknown }) : null;
        return saved?.doc && saved.base ? { doc: normalizeDoc(saved.doc), base: normalizeDoc(saved.base) } : null;
    } catch {
        return null;
    }
}

function writeDraft(doc: DesignDoc, base: DesignDoc): void {
    try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ doc, base }));
    } catch {
        /* no storage: edits live until the page closes */
    }
}

function clearDraft(): void {
    try {
        localStorage.removeItem(DRAFT_KEY);
    } catch {
        /* nothing to clear */
    }
}
