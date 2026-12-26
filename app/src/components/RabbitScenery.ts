import { Texture, type Sprite } from 'pixi.js';

// Bake the atmospheric perspective once per scene, not as a full-screen filter on every frame.
export function distant(source: Texture, scene: 'forest' | 'trail' | 'water') {
    if (source === Texture.WHITE) return source;
    const canvas = document.createElement('canvas');
    const w = canvas.width = source.width, h = canvas.height = source.height;
    const ctx = canvas.getContext('2d')!;
    const underwater = scene === 'water';
    const radius = Math.max(.65, Math.min(w, h) / (scene === 'forest' ? 190 : 650));
    let image = source.source.resource as CanvasImageSource;
    if (scene === 'forest') {
        // A low-resolution underlay keeps the edges opaque and softens the view on mobile
        // browsers without Canvas filters. Keep the original framing for the moving mill.
        const small = document.createElement('canvas');
        small.width = Math.round(w / (2 * radius));
        small.height = Math.round(h / (2 * radius));
        small.getContext('2d')!.drawImage(image, 0, 0, small.width, small.height);
        ctx.drawImage(small, 0, 0, w, h);
        if (!('filter' in ctx)) image = small;
    }
    ctx.filter = 'blur(' + radius + 'px) saturate(.8)';
    ctx.drawImage(image, -4, -4, w + 8, h + 8);
    ctx.filter = 'none';
    const veil = ctx.createLinearGradient(0, 0, 0, h);
    veil.addColorStop(0, underwater ? '#06304740' : '#1824440d');
    veil.addColorStop(.68, underwater ? '#04243b54' : '#19264457');
    veil.addColorStop(1, underwater ? '#03223988' : '#111b3966');
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, w, h);
    return Texture.from(canvas);
}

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
        const image = source.source.resource as CanvasImageSource;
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
        texture = Texture.from(canvas);
        cache.set(id, texture);
    }
    const sx = sprite.scale.x, sy = sprite.scale.y;
    sprite.texture = texture;
    sprite.scale.set(sx, sy);
    sprite.anchor.y = (h + pad) / (h + 2 * pad);
}
