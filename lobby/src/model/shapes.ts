/**
 * Tile shapes of the lobby grid: a banner covers `w × h` square cells.
 *
 * Horizontal, vertical and square shapes in three sizes can be mixed freely; `data/lobby.json`
 * names them (`"hero"`) or gives the cells (`"3x2"`). The packer may shrink a shape to fill a hole
 * (`candidates`) and grow a tile to close a gap (`packer.ts → fillGaps`).
 */

/** A size in grid cells. */
export interface Shape {
    w: number;
    h: number;
}

export type Orientation = 'horizontal' | 'vertical' | 'square';

/** The named shapes (cells). 3 × 2 and 2 × 3 are exactly the GPT pictures (1536 × 1024, 1024 × 1536). */
export const SHAPES = {
    /** big horizontal – full width on a phone */
    hero: { w: 4, h: 2 },
    /** medium horizontal, 3:2 */
    landscape: { w: 3, h: 2 },
    /** small horizontal strip, 2:1 */
    wide: { w: 2, h: 1 },
    /** big vertical, 1:2 */
    tower: { w: 2, h: 4 },
    /** medium vertical, 2:3 */
    tall: { w: 2, h: 3 },
    /** small vertical, 1:2 */
    slim: { w: 1, h: 2 },
    /** medium square */
    square: { w: 2, h: 2 },
    /** one cell – the last resort that always fits */
    small: { w: 1, h: 1 },
} as const satisfies Record<string, Shape>;

export type ShapeName = keyof typeof SHAPES;

const CELLS = /^(\d+)\s*[x×]\s*(\d+)$/;
const MAX_CELLS = 12;

/** `"hero"` or `"3x2"` → the shape; null for anything else. */
export function parseShape(value: string | undefined): Shape | null {
    if (!value) return null;
    const named = (SHAPES as Record<string, Shape>)[value];
    if (named) return { ...named };
    const match = CELLS.exec(value.trim());
    if (!match) return null;
    const w = Number(match[1]);
    const h = Number(match[2]);
    return w >= 1 && h >= 1 && w <= MAX_CELLS && h <= MAX_CELLS ? { w, h } : null;
}

export function orientation(shape: Shape): Orientation {
    return shape.w > shape.h ? 'horizontal' : shape.w < shape.h ? 'vertical' : 'square';
}

/** Width over height, in cells. */
export function cellAspect(shape: Shape): number {
    return shape.w / shape.h;
}

/** Not wider than the grid. */
export function clampShape(shape: Shape, columns: number): Shape {
    return { w: Math.min(shape.w, columns), h: shape.h };
}

/**
 * The shapes to try, in order, when `shape` does not fit where the next banner must go:
 * the shape itself, then every named shape that fits inside it – bigger first, the same orientation
 * first among equals – and finally one cell.
 */
export function candidates(shape: Shape): Shape[] {
    const own = orientation(shape);
    const smaller = Object.values(SHAPES)
        .filter((s) => s.w <= shape.w && s.h <= shape.h && !(s.w === shape.w && s.h === shape.h))
        .sort((a, b) => b.w * b.h - a.w * a.h || Number(orientation(b) === own) - Number(orientation(a) === own));
    return [shape, ...smaller.map((s) => ({ ...s }))];
}
