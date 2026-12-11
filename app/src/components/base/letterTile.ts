import { Container, Graphics, Sprite, type Texture } from 'pixi.js';

/** How a letter tile looks: drawn colours, or its picture (a blank tile; the letter and points are written on it). */
export interface LetterLook {
    tile: number;
    edge: number;
    letter: number;
    value: number;
    image: Texture | null;
}

/**
 * Draws a square letter tile into `view` (its old content goes), centred on (0, 0): the letter big, its points
 * small in the corner. `label` makes the text (the component's own `make(Label, …)`).
 */
export function drawLetterTile(view: Container, letter: string, value: number | null, size: number, look: LetterLook, label: (text: string, px: number, color: number) => Container): void {
    for (const child of view.removeChildren()) child.destroy();
    const r = size * 0.14;
    view.addChild(new Graphics().roundRect(-size / 2 + 1, -size / 2 + 2, size, size, r).fill({ color: 0x000000, alpha: 0.35 }));
    if (look.image) {
        const face = new Sprite(look.image);
        face.anchor.set(0.5);
        face.setSize(size, size);
        view.addChild(face);
    } else {
        view.addChild(new Graphics().roundRect(-size / 2, -size / 2, size, size, r).fill(look.tile).stroke({ color: look.edge, width: 1.2 }));
        view.addChild(new Graphics().roundRect(-size / 2 + 2, -size / 2 + 2, size - 4, size * 0.3, r * 0.7).fill({ color: 0xffffff, alpha: 0.25 }));
    }
    const big = label(letter, size * 0.58, look.letter);
    big.position.set(-size * 0.04, -size * 0.02);
    view.addChild(big);
    if (value !== null) {
        const small = label(String(value), size * 0.26, look.value);
        small.position.set(size * 0.3, size * 0.28);
        view.addChild(small);
    }
}
