import type { Container } from 'pixi.js';

/**
 * Layout helpers. Components can expose `layoutWidth` / `layoutHeight`
 * (their real size without shadows / halos); otherwise bounds are used.
 */
export interface Size {
    width: number;
    height: number;
}

type Sized = { layoutWidth?: number; layoutHeight?: number; buttonWidth?: number; buttonHeight?: number; rowWidth?: number; rowHeight?: number };

export function sizeOf(c: Container): Size {
    const s = c as unknown as Sized;
    return {
        width: s.layoutWidth ?? s.buttonWidth ?? s.rowWidth ?? c.width / (c.scale.x || 1),
        height: s.layoutHeight ?? s.buttonHeight ?? s.rowHeight ?? c.height / (c.scale.y || 1),
    };
}

export type Align = 'start' | 'center' | 'end';

export interface StackOptions {
    direction?: 'vertical' | 'horizontal';
    gap?: number;
    /** Cross-axis alignment. Default 'start'. */
    align?: Align;
    /** Fixed cross-axis size for alignment (default: the largest item). */
    crossSize?: number;
}

/**
 * Place items one after another (positions only, does not reparent).
 * Numbers in the list add extra space. Returns the total size.
 */
export function stack(items: (Container | number)[], options: StackOptions = {}): Size {
    const vertical = (options.direction ?? 'vertical') === 'vertical';
    const gap = options.gap ?? 8;
    const align = options.align ?? 'start';
    const views = items.filter((i): i is Container => typeof i !== 'number');
    const cross = options.crossSize ?? Math.max(0, ...views.map((v) => (vertical ? sizeOf(v).width : sizeOf(v).height)));

    let main = 0;
    let first = true;
    for (const item of items) {
        if (typeof item === 'number') {
            main += item;
            continue;
        }
        if (!first) main += gap;
        first = false;
        const s = sizeOf(item);
        const itemCross = vertical ? s.width : s.height;
        const offset = align === 'center' ? (cross - itemCross) / 2 : align === 'end' ? cross - itemCross : 0;
        if (vertical) item.position.set(Math.round(offset), Math.round(main));
        else item.position.set(Math.round(main), Math.round(offset));
        main += vertical ? s.height : s.width;
    }
    return vertical ? { width: cross, height: main } : { width: main, height: cross };
}

export interface GridOptions {
    columns: number;
    /** Default: widest item. */
    cellWidth?: number;
    /** Default: tallest item. */
    cellHeight?: number;
    gap?: number;
    /** Center items inside their cell. Default true. */
    center?: boolean;
}

/** Place items in a grid, row by row. Returns the total size. */
export function grid(items: Container[], options: GridOptions): Size {
    const gap = options.gap ?? 8;
    const sizes = items.map(sizeOf);
    const cw = options.cellWidth ?? Math.max(0, ...sizes.map((s) => s.width));
    const ch = options.cellHeight ?? Math.max(0, ...sizes.map((s) => s.height));
    const center = options.center ?? true;
    items.forEach((item, i) => {
        const col = i % options.columns;
        const row = Math.floor(i / options.columns);
        const dx = center ? (cw - sizes[i].width) / 2 : 0;
        const dy = center ? (ch - sizes[i].height) / 2 : 0;
        item.position.set(Math.round(col * (cw + gap) + dx), Math.round(row * (ch + gap) + dy));
    });
    const cols = Math.min(options.columns, items.length);
    const rows = Math.ceil(items.length / options.columns);
    return { width: cols * cw + Math.max(0, cols - 1) * gap, height: rows * ch + Math.max(0, rows - 1) * gap };
}

export interface AnchorOptions {
    /** 0 = left, 0.5 = center, 1 = right. */
    x?: number;
    /** 0 = top, 0.5 = middle, 1 = bottom. */
    y?: number;
    /** Extra offset in px (positive = towards the center from the anchored edge is NOT implied; plain +x / +y). */
    offsetX?: number;
    offsetY?: number;
    /** Size of the view (default: sizeOf). */
    size?: Size;
}

/**
 * Pin a view to a point of the screen, e.g. bottom-center:
 * `anchor(hand, w, h, { x: 0.5, y: 1, offsetY: -20 })`.
 * The view's own matching point is used (its bottom-center goes to the screen's bottom-center).
 */
export function anchor(view: Container, screenW: number, screenH: number, options: AnchorOptions = {}): void {
    const ax = options.x ?? 0.5;
    const ay = options.y ?? 0.5;
    const s = options.size ?? sizeOf(view);
    const w = s.width * view.scale.x;
    const h = s.height * view.scale.y;
    view.position.set(
        Math.round(screenW * ax - w * ax + (options.offsetX ?? 0)),
        Math.round(screenH * ay - h * ay + (options.offsetY ?? 0)),
    );
}
