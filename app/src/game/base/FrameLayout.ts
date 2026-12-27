import type { SceneSize } from './GameHost';

/** From this width / height up a scene counts as wide (desktop, or a phone held sideways). Same as `Backdrop.wideRatio`. */
export const WIDE_RATIO = 1.15;

/** The design frame of the wide (desktop) layouts: 16 : 9, the shape of the wide gold table. */
export const WIDE_FRAME = { width: 1200, height: 675 } as const;

/** Anything a game puts on the scene (a component): it can be moved and scaled. */
export interface Placeable {
    position: { set(x: number, y: number): void };
    scale: { set(value: number): void };
}

/** A design frame fitted into the scene: `place` puts a part at a point of the frame. */
export interface FramePlacer {
    readonly frame: { width: number; height: number };
    readonly scale: number;
    place(part: Placeable, x: number, y: number): void;
    /** Puts a part so that its top center is at (x, y). */
    center(part: Placeable & { layoutWidth: number }, x: number, y: number): void;
}

/** True when the scene should get the wide layout. */
export function isWide({ width, height }: SceneSize): boolean {
    return width >= height * WIDE_RATIO;
}

/** Reclaim phone margins for long hands without expanding into desktop seats. */
export function handWidth(size: SceneSize, scale: number): number {
    return isWide(size) ? 392 : Math.min(468, Math.floor(size.width / scale) - 8);
}

/** Fits `frame` into the scene (centered, kept in proportion) and returns how to place parts on it. */
export function fitFrame({ width, height }: SceneSize, frame: { width: number; height: number }): FramePlacer {
    const scale = Math.min(width / frame.width, height / frame.height);
    const left = (width - frame.width * scale) / 2;
    const top = (height - frame.height * scale) / 2;
    const place = (part: Placeable, x: number, y: number) => {
        part.position.set(left + x * scale, top + y * scale);
        part.scale.set(scale);
    };
    return { frame, scale, place, center: (part, x, y) => place(part, x - part.layoutWidth / 2, y) };
}

type SizedPart = Placeable & { layoutWidth: number; layoutHeight: number };

const topRowTitles = new WeakSet<Placeable>();

export function isTopRowTitle(part: Placeable): boolean {
    return topRowTitles.has(part);
}

/** In play.html the scene starts just below the controls row (scaled with playControls.css on narrow screens). */
export function placeInTopRow(size: SceneSize, title: SizedPart, centered = false): boolean {
    if (!size.topInset) return false;
    topRowTitles.add(title);
    const button = Math.min(40, size.width * 0.105);
    const side = button * 2 + Math.min(15, size.width * 0.0394) + 6;
    const room = Math.max(1, size.width - 2 * side);
    const scale = Math.min(1.25, room / Math.max(1, title.layoutWidth), button / Math.max(1, title.layoutHeight));
    title.scale.set(scale);
    title.position.set(size.width / 2 - (centered ? 0 : title.layoutWidth * scale / 2), -button / 2 - (centered ? 0 : title.layoutHeight * scale / 2));
    return true;
}

/** The shape of the room `fitBoardColumn` leaves the board while the rows above and below stay at full size:
 * its height ÷ width on screen. A board of this shape fills the column with no empty space. */
export function boardRoomAspect(size: SceneSize, above: number, below: number): number {
    const width = Math.max(1, size.width);
    const height = Math.max(1, size.height);
    const chrome = (size.topInset ? 0 : 62) + above + below;
    const ui = Math.min(width / 400, height / (chrome + 120));
    return Math.max(0, height - chrome * ui) / (width * 0.99);
}

/** Give the board the available width, then compact the control rows on short screens.
 * Rows use a 400-point column. Board coordinates use their own uniform scale.
 * Outside pieces (Morris) and the second fleet (Battleship) count towards the height.
 */
export function fitBoardColumn(size: SceneSize, board: SizedPart, above: number, below: number, options: { outside?: number; gap?: number } = {}) {
    const width = Math.max(1, size.width);
    const height = Math.max(1, size.height);
    const full = width / 400;
    const inset = size.topInset ? 0 : 62;
    const chrome = inset + above + below + (options.gap ?? 0);
    const outside = options.outside ?? 0;
    const rows = options.gap === undefined ? 1 : 2;
    const span = board.layoutHeight * (rows + 2 * outside);
    const maxScale = width * 0.99 / board.layoutWidth;
    // Keep controls legible even for very tall boards that always run out of height first.
    const minUi = full * (span > board.layoutWidth * 2.5 ? 0.95 : 0.76);
    const ui = Math.min(full, Math.max(minUi, (height - span * maxScale) / chrome), height / (chrome + 120));
    const scale = Math.min(maxScale, (height - chrome * ui) / span);
    const padding = Math.max(0, (height - chrome * ui - span * scale) / 2);
    const top = inset + above;
    const boardHeight = board.layoutHeight * scale / ui;
    const first = top + outside * boardHeight;
    const bottom = top + span * scale / ui + (options.gap ?? 0);
    const place = (part: Placeable, x: number, y: number) => {
        part.position.set(width / 2 + (x - 200) * ui, padding + y * ui);
        part.scale.set(ui);
    };
    const center = (part: SizedPart, y: number) => place(part, 200 - part.layoutWidth / 2, y);
    const placeBoard = (part: SizedPart, y: number) => {
        part.position.set((width - part.layoutWidth * scale) / 2, padding + y * ui);
        part.scale.set(scale);
    };
    placeBoard(board, first);
    return { place, center, placeBoard, inset, first, bottom, boardHeight, middle: first + boardHeight / 2 };
}
