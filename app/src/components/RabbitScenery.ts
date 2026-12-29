import { Texture, type Sprite } from 'pixi.js';
import { paintFrom } from '../elements';

// Pad the silhouette for the shadow, preserving the world coordinates of the original artwork.
export function playable(sprite: Sprite, cache: Map<string, Texture>, light: string) {
    const source = sprite.texture;
    if (source === Texture.WHITE) return;
    const id = 'edge/' + source.uid;
    const w = source.width, h = source.height, pad = Math.ceil(h * .16);
    let texture = cache.get(id);
    if (!texture) {
        const canvas = document.createElement('canvas');
        canvas.width = w + pad * 2;
        canvas.height = h + pad * 2;
        const ctx = canvas.getContext('2d')!;
        texture = Texture.from(canvas);
        paintFrom(source, texture, (image) => {
            ctx.shadowColor = '#100d22';
            ctx.shadowBlur = h * .09;
            ctx.shadowOffsetY = h * .045;
            ctx.drawImage(image, pad, pad);
            ctx.shadowBlur = h * .035;
            ctx.shadowOffsetY = -h * .025;
            ctx.drawImage(image, pad, pad);
            ctx.shadowColor = 'transparent';
            ctx.globalCompositeOperation = 'source-atop';
            const rim = ctx.createLinearGradient(0, pad, 0, pad + h * .65);
            rim.addColorStop(0, light);
            rim.addColorStop(.35, light + '00');
            rim.addColorStop(1, '#110c292b');
            ctx.fillStyle = rim;
            ctx.fillRect(pad, pad, w, h);
        });
        cache.set(id, texture);
    }
    const sx = sprite.scale.x, sy = sprite.scale.y;
    sprite.texture = texture;
    sprite.scale.set(sx, sy);
    sprite.anchor.y = (h + pad) / (h + 2 * pad);
}
