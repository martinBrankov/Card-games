/** „Бисерна змия“: the field and the tracks the snake crawls along – pure geometry (no Pixi), used by the logic and the sim. */

export interface Pt {
    x: number;
    y: number;
}

/** A place on a track and which way the track goes there (radians, screen coordinates: y down). */
export interface TrackPoint extends Pt {
    angle: number;
}

/** The field the tracks lie on, px. */
export const FIELD = { width: 380, height: 530 } as const;
/** A pearl's radius; pearls in the snake touch at `GAP` (their diameter), px. */
export const BALL_R = 11;
export const GAP = 2 * BALL_R;
/** The groove the pearls roll in is this wide, px. */
export const GROOVE = 30;
/** A track is kept as a point every this many px of its length. */
const STEP = 2;
/** Fillets of the corner tracks: this radius, px (more than half the groove, so its inner edge stays round). */
const CORNER = 20;

export interface Track {
    id: string;
    /** Its name in the game (Bulgarian). */
    name: string;
    /** A point every `STEP` px from the snake's burrow (0) to the treasure (`length`). */
    points: Pt[];
    length: number;
    /** Where the shooter stands. */
    shooter: Pt;
    /** The snake rushes in until its head is this far along (a fraction of the length). */
    intro: number;
}

/** The track's point `s` px from its start (before 0 and past the end: straight on along the first / last bit). */
export function pointAt(track: Track, s: number): TrackPoint {
    const pts = track.points;
    const last = pts.length - 1;
    if (s <= 0 || s >= track.length) {
        const [a, b] = s <= 0 ? [pts[0], pts[1]] : [pts[last - 1], pts[last]];
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const from = s <= 0 ? pts[0] : pts[last];
        const d = s <= 0 ? s : s - track.length;
        return { x: from.x + Math.cos(angle) * d, y: from.y + Math.sin(angle) * d, angle };
    }
    const i = Math.min(last - 1, Math.floor(s / STEP));
    const t = s / STEP - i;
    const a = pts[i];
    const b = pts[i + 1];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

// ---------------------------------------------------------------- building a track

/** A polyline through `corners`, each corner rounded with a fillet of `radius` (smaller where the sides are short). */
function rounded(corners: Pt[], radius: number): Pt[] {
    const out: Pt[] = [corners[0]];
    for (let i = 1; i < corners.length - 1; i++) {
        const [a, b, c] = [corners[i - 1], corners[i], corners[i + 1]];
        const ab = Math.hypot(b.x - a.x, b.y - a.y);
        const bc = Math.hypot(c.x - b.x, c.y - b.y);
        const d1 = { x: (b.x - a.x) / ab, y: (b.y - a.y) / ab };
        const d2 = { x: (c.x - b.x) / bc, y: (c.y - b.y) / bc };
        const cross = d1.x * d2.y - d1.y * d2.x;
        const turn = Math.acos(Math.max(-1, Math.min(1, d1.x * d2.x + d1.y * d2.y)));
        if (turn < 1e-6) {
            out.push(b);
            continue;
        }
        // the fillet touches both sides this far from the corner (at most half of each side)
        const reach = Math.min(radius * Math.tan(turn / 2), ab / 2, bc / 2);
        const r = reach / Math.tan(turn / 2);
        const p1 = { x: b.x - d1.x * reach, y: b.y - d1.y * reach };
        const side = cross > 0 ? 1 : -1;
        const centre = { x: p1.x - side * d1.y * r, y: p1.y + side * d1.x * r };
        const from = Math.atan2(p1.y - centre.y, p1.x - centre.x);
        const n = Math.max(2, Math.ceil((r * turn) / 1.5));
        for (let k = 0; k <= n; k++) {
            const a2 = from + (side * turn * k) / n;
            out.push({ x: centre.x + Math.cos(a2) * r, y: centre.y + Math.sin(a2) * r });
        }
    }
    out.push(corners[corners.length - 1]);
    return out;
}

/**
 * An oval spiral round `centre`, clockwise on screen from the top, its radii shrinking from `outer` to `inner`
 * over `turns`; with `waves` the line swells in and out that many times a round (by `swell` of the radius; at
 * its widest at the start), the same on every round, so the rounds stay apart.
 */
function ovalSpiral(centre: Pt, outer: Pt, inner: Pt, turns: number, waves = 0, swell = 0): Pt[] {
    const out: Pt[] = [];
    const n = Math.ceil(turns * 900);
    for (let k = 0; k <= n; k++) {
        const t = k / n;
        const angle = -Math.PI / 2 + t * turns * 2 * Math.PI;
        const wave = 1 + swell * Math.cos(waves * (angle + Math.PI / 2));
        const rx = (outer.x + (inner.x - outer.x) * t) * wave;
        const ry = (outer.y + (inner.y - outer.y) * t) * wave;
        out.push({ x: centre.x + Math.cos(angle) * rx, y: centre.y + Math.sin(angle) * ry });
    }
    return out;
}

/** The same line with a point every `STEP` px along it (the rest shorter than a step is left off). */
function resample(raw: Pt[]): { points: Pt[]; length: number } {
    const points: Pt[] = [{ ...raw[0] }];
    let need = STEP;
    for (let i = 1; i < raw.length; i++) {
        let a = raw[i - 1];
        const b = raw[i];
        let left = Math.hypot(b.x - a.x, b.y - a.y);
        while (left >= need) {
            const t = need / left;
            a = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            points.push(a);
            left -= need;
            need = STEP;
        }
        need -= left;
    }
    return { points, length: (points.length - 1) * STEP };
}

function track(id: string, name: string, raw: Pt[], shooter: Pt, intro: number): Track {
    return { id, name, shooter, intro, ...resample(raw) };
}

const W = FIELD.width;
const H = FIELD.height;

/**
 * The tracks, played in this order (then again, faster). Grooves of neighbouring rounds are 40 px apart or more
 * (`GROOVE` 30 + a margin), nothing comes closer than 15 px to the field's edge, the shooter stands clear of
 * every groove – `pearl-snake.sim.ts` checks it.
 */
export const TRACKS: readonly Track[] = [
    // rows back and forth over the top, down the right side, rows back and forth at the bottom; the shooter between
    track(
        'serpentine',
        'Серпентина',
        rounded(
            [
                { x: 40, y: 26 }, { x: 358, y: 26 }, { x: 358, y: 96 }, { x: 22, y: 96 }, { x: 22, y: 166 }, { x: 358, y: 166 },
                { x: 358, y: 508 }, { x: 22, y: 508 }, { x: 22, y: 438 }, { x: 285, y: 438 }, { x: 285, y: 368 }, { x: 92, y: 368 },
            ],
            35,
        ),
        { x: W / 2, y: 267 },
        0.22,
    ),
    // an oval whirlpool, two rounds and a quarter, the shooter in its eye
    track('whirlpool', 'Водовъртеж', [{ x: 42, y: 25 }, ...ovalSpiral({ x: W / 2, y: 265 }, { x: 165, y: 240 }, { x: 75, y: 110 }, 2.25)], { x: W / 2, y: 265 }, 0.24),
    // a wavy oval spiral, like the petals of a flower, a round and three quarters
    track('flower', 'Цвете', [{ x: 50, y: 23 }, ...ovalSpiral({ x: W / 2, y: 265 }, { x: 155, y: 228 }, { x: 80, y: 112 }, 1.75, 6, 0.06)], { x: W / 2, y: 265 }, 0.24),
    // a square spiral inwards, three rounds, the shooter in the middle
    track(
        'spiral',
        'Спирала',
        rounded(
            [
                { x: 50, y: 24 }, { x: W - 24, y: 24 }, { x: W - 24, y: H - 24 }, { x: 24, y: H - 24 },
                { x: 24, y: 64 }, { x: W - 64, y: 64 }, { x: W - 64, y: H - 64 }, { x: 64, y: H - 64 },
                { x: 64, y: 104 }, { x: W - 104, y: 104 }, { x: W - 104, y: H - 104 }, { x: 104, y: H - 104 },
                { x: 104, y: 144 }, { x: W - 144, y: 144 },
            ],
            CORNER,
        ),
        { x: W / 2, y: 290 },
        0.26,
    ),
];
