import { Container, Graphics, Sprite, type Texture } from 'pixi.js';

/** How a domino tile looks: drawn colours, and the blank face picture (a horizontal tile without pips). */
export interface DominoLook {
    face: number;
    edge: number;
    pip: number;
    divider: number;
    faceImage: Texture | null;
}

/** Pips of 0–6 in a half of a tile: (column, row) in −1 … 1, for a half seen upright (a vertical tile). */
const PIPS: Readonly<Record<number, [number, number][]>> = {
    0: [],
    1: [[0, 0]],
    2: [
        [-1, -1],
        [1, 1],
    ],
    3: [
        [-1, -1],
        [0, 0],
        [1, 1],
    ],
    4: [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
    ],
    5: [
        [-1, -1],
        [1, -1],
        [0, 0],
        [-1, 1],
        [1, 1],
    ],
    6: [
        [-1, -1],
        [1, -1],
        [-1, 0],
        [1, 0],
        [-1, 1],
        [1, 1],
    ],
};

/**
 * Draws a domino tile into `view` (its old content goes), centred on (0, 0): `long` × `long / 2`, `a` on the
 * left (top when `vertical`), `b` on the right (bottom); `back`: the plain other side. The pips are drawn over the face (picture or drawn).
 */
export function drawDomino(view: Container, a: number, b: number, long: number, vertical: boolean, look: DominoLook, back = false): void {
    for (const child of view.removeChildren()) child.destroy();
    const short = long / 2;
    const w = vertical ? short : long;
    const h = vertical ? long : short;
    const radius = long * 0.08;
    const shadow = new Graphics().roundRect(-w / 2 + 1, -h / 2 + 2, w, h, radius).fill({ color: 0x000000, alpha: 0.35 });
    view.addChild(shadow);
    if (back) {
        view.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, radius).fill(look.edge).stroke({ color: look.face, width: 1.4 }));
        return;
    }
    if (look.faceImage) {
        const face = new Sprite(look.faceImage);
        face.anchor.set(0.5);
        face.setSize(long, short);
        if (vertical) face.rotation = Math.PI / 2;
        view.addChild(face);
    } else {
        view.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, radius).fill(look.face).stroke({ color: look.edge, width: 1.2 }));
        const line = new Graphics();
        if (vertical) line.moveTo(-w / 2 + short * 0.14, 0).lineTo(w / 2 - short * 0.14, 0);
        else line.moveTo(0, -h / 2 + short * 0.14).lineTo(0, h / 2 - short * 0.14);
        view.addChild(line.stroke({ color: look.divider, width: 1.4 }));
    }
    const pips = new Graphics();
    const r = short * 0.085;
    const step = short * 0.26;
    [a, b].forEach((value, half) => {
        const sign = half === 0 ? -1 : 1;
        const cx = vertical ? 0 : (sign * long) / 4;
        const cy = vertical ? (sign * long) / 4 : 0;
        for (const [col, row] of PIPS[value] ?? []) {
            // a horizontal tile turns the upright pattern a quarter
            const x = vertical ? col : row;
            const y = vertical ? row : -col;
            pips.circle(cx + x * step, cy + y * step, r);
        }
    });
    view.addChild(pips.fill(look.pip));
}

/** Size of a tile as it lies: doubles across the line, others along it. */
export function dominoBox(long: number, double: boolean): { width: number; height: number } {
    return double ? { width: long / 2, height: long } : { width: long, height: long / 2 };
}
