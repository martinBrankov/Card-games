import { Container, Sprite, type Texture } from 'pixi.js';

/** Reuse scene sprites across frames. Flips and rotation are local to the anchor. */
export class SpriteLayer extends Container {
    private readonly pool: Sprite[] = [];
    private used = 0;

    beginFrame(): void {
        for (let i = 0; i < this.used; i++) this.pool[i].visible = false;
        this.used = 0;
    }

    place(texture: Texture, x: number, y: number, width: number, height: number, ax = 0.5, ay = 0.5): Sprite {
        const i = this.used++;
        const sprite = this.pool[i] ?? (this.pool[i] = this.addChild(new Sprite(texture)));
        sprite.texture = texture;
        sprite.visible = true;
        sprite.anchor.set(ax, ay);
        sprite.position.set(x, y);
        sprite.scale.set(width / texture.width, height / texture.height);
        sprite.rotation = 0;
        sprite.tint = 0xffffff;
        return sprite;
    }
}
