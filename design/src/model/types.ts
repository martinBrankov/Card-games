/**
 * The design document: everything Martin changes in the design tool.
 * It lives in `design/data/design.json`. The tool commits it through the GitHub API, and agents edit it with git.
 * An agent carries the changes into the real code (`app/src`), then removes them and closes the comments.
 */

/** Where an entry's frame sits on the canvas (world units). */
export interface FramePlacement {
    x: number;
    y: number;
}

/** A change to one part (element / component) inside a frame. */
export interface PartChange {
    /** `Kind:id` label of the part when it was changed (for people and agents; the path is the address). */
    label: string;
    /** Settings merged into the part's config (`configure()`), only what was changed. */
    config?: Record<string, unknown>;
    /** New position in the parent's coordinates; `fromX/fromY` = where the code put it. */
    position?: { x: number; y: number; fromX: number; fromY: number };
    updatedAt: string;
}

export type CommentStatus = 'open' | 'done';

export interface CommentReply {
    author: string;
    text: string;
    at: string;
}

/** A comment pinned on a frame (and usually on a part inside it). */
export interface DesignComment {
    id: string;
    /** Library entry id, e.g. `components/hand`, `games/belot`. */
    frame: string;
    /** Path of the part it is about (`ActionBar[0]/Button[2]`), '' = the whole frame. */
    target: string;
    /** `Kind:id` of the target when the comment was written. */
    targetLabel: string;
    /** Pin position in frame coordinates (px from the frame's top-left). */
    x: number;
    y: number;
    /**
     * The pin relative to the target part's top-left corner (frame px), so it follows the part
     * when the game moves it (cards in a hand, a banner…). `x, y` = where it was when written.
     */
    anchor?: { dx: number; dy: number };
    text: string;
    status: CommentStatus;
    author: string;
    createdAt: string;
    updatedAt: string;
    replies: CommentReply[];
}

/**
 * A moment of a game, frozen with ⏸: comments and changes made while paused belong to this
 * moment only (frame id `<game frame>@<scene id>`, e.g. `games/belot@s1`), to be done later.
 */
export interface DesignScene {
    id: string;
    /** The game frame it was taken from, e.g. `games/belot`. */
    game: string;
    name: string;
    createdAt: string;
    /** Picture of the moment, relative to design/data/ (`scenes/<id>.webp`), once saved. */
    image?: string;
    /** The picture as a data URL until it is saved to the repo. */
    imageData?: string;
    /** Where the game was: its state machine's state and tags (phase). */
    state?: { value: unknown; tags: string[] };
}

/** Frame id of a scene: `games/belot@s1`. */
export function sceneFrameId(scene: Pick<DesignScene, 'game' | 'id'>): string {
    return `${scene.game}@${scene.id}`;
}

export interface DesignDoc {
    version: 1;
    updatedAt: string;
    /** Frame placements that differ from the default grid. */
    frames: Record<string, FramePlacement>;
    /** entry id → part path → change. */
    changes: Record<string, Record<string, PartChange>>;
    comments: DesignComment[];
    /** Paused moments of games (see DesignScene). */
    scenes: DesignScene[];
}

export function emptyDoc(): DesignDoc {
    return { version: 1, updatedAt: new Date(0).toISOString(), frames: {}, changes: {}, comments: [], scenes: [] };
}

/** Accepts anything that looks like a doc; fills what is missing. */
export function normalizeDoc(value: unknown): DesignDoc {
    const doc = emptyDoc();
    if (!value || typeof value !== 'object') return doc;
    const v = value as Partial<DesignDoc>;
    return {
        version: 1,
        updatedAt: typeof v.updatedAt === 'string' ? v.updatedAt : doc.updatedAt,
        frames: v.frames && typeof v.frames === 'object' ? v.frames : {},
        changes: v.changes && typeof v.changes === 'object' ? v.changes : {},
        comments: Array.isArray(v.comments) ? v.comments.map((c) => ({ ...c, replies: Array.isArray(c.replies) ? c.replies : [] })) : [],
        scenes: Array.isArray(v.scenes) ? v.scenes : [],
    };
}
