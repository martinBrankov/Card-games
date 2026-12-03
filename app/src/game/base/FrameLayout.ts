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
