import { Graphics, Sprite, Texture, type Container } from 'pixi.js';
import type { AssetResolver } from './context';

/**
 * Simple vector icons, drawn in WHITE and centered on (0, 0),
 * so a parent (e.g. Button) can tint them.
 */

export function playIcon(size = 24): Graphics {
    const s = size / 2;
    return new Graphics().poly([-s * 0.6, -s, s, 0, -s * 0.6, s]).fill(0xffffff);
}

export function plusIcon(size = 24, thickness = size / 6): Graphics {
    const s = size / 2;
    const t = thickness / 2;
    return new Graphics()
        .roundRect(-s, -t, size, thickness, t)
        .fill(0xffffff)
        .roundRect(-t, -s, thickness, size, t)
        .fill(0xffffff);
}

export function minusIcon(size = 24, thickness = size / 6): Graphics {
    const t = thickness / 2;
    return new Graphics().roundRect(-size / 2, -t, size, thickness, t).fill(0xffffff);
}

export function closeIcon(size = 24, thickness = size / 6): Graphics {
    const g = plusIcon(size, thickness);
    g.rotation = Math.PI / 4;
    return g;
}

export function pauseIcon(size = 24): Graphics {
    const s = size / 2;
    const bar = size * 0.3;
    return new Graphics()
        .roundRect(-s * 0.8, -s, bar, size, 2)
        .fill(0xffffff)
        .roundRect(s * 0.8 - bar, -s, bar, size, 2)
        .fill(0xffffff);
}

export function sendIcon(size = 24): Graphics {
    const s = size / 2;
    return new Graphics()
        .poly([-s, -s * 0.85, s, 0, -s, s * 0.85, -s * 0.55, 0])
        .fill(0xffffff);
}

export function chevronIcon(size = 24, direction: 'down' | 'up' | 'left' | 'right' = 'down'): Graphics {
    const s = size / 2;
    const g = new Graphics()
        .moveTo(-s * 0.8, -s * 0.35)
        .lineTo(0, s * 0.45)
        .lineTo(s * 0.8, -s * 0.35)
        .stroke({ width: Math.max(2, size / 8), color: 0xffffff, cap: 'round', join: 'round' });
    g.rotation = { down: 0, up: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 }[direction];
    return g;
}

export function checkIcon(size = 24): Graphics {
    const s = size / 2;
    return new Graphics()
        .moveTo(-s * 0.8, 0)
        .lineTo(-s * 0.2, s * 0.6)
        .lineTo(s * 0.85, -s * 0.6)
        .stroke({ width: Math.max(2, size / 7), color: 0xffffff, cap: 'round', join: 'round' });
}

/** An arrow turning back (undo): the refresh arrow, mirrored. */
export function undoIcon(size = 24): Graphics {
    const g = refreshIcon(size);
    g.scale.x = -1;
    return g;
}

/** A gear (settings): a ring with eight teeth. */
export function gearIcon(size = 24): Graphics {
    const r = size * 0.3;
    const g = new Graphics();
    for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const w = size * 0.09;
        g.poly([c * r - s * w, s * r + c * w, c * (r + size * 0.14) - s * w, s * (r + size * 0.14) + c * w, c * (r + size * 0.14) + s * w, s * (r + size * 0.14) - c * w, c * r + s * w, s * r - c * w]).fill(0xffffff);
    }
    return g.circle(0, 0, r).fill(0xffffff).circle(0, 0, r * 0.42).cut();
}

/** Three bars (a menu). */
export function menuIcon(size = 24): Graphics {
    const w = size * 0.42;
    const gap = size * 0.28;
    const g = new Graphics();
    for (const y of [-gap, 0, gap]) g.moveTo(-w, y).lineTo(w, y);
    return g.stroke({ width: Math.max(2, size / 8), color: 0xffffff, cap: 'round' });
}

export function refreshIcon(size = 24): Graphics {
    const r = size * 0.38;
    const w = Math.max(2, size / 8);
    const g = new Graphics().arc(0, 0, r, -Math.PI * 0.35, Math.PI * 1.45).stroke({ width: w, color: 0xffffff, cap: 'round' });
    const a = -Math.PI * 0.35;
    const tip = { x: Math.cos(a) * r, y: Math.sin(a) * r };
    g.poly([tip.x + w * 1.6, tip.y - w * 0.6, tip.x - w * 0.9, tip.y - w * 1.6, tip.x - w * 0.2, tip.y + w * 1.4]).fill(0xffffff);
    return g;
}

/** Built-in icons by name – usable anywhere an icon asset is expected (e.g. Button `icon: 'play'`). */
export const BUILTIN_ICONS: Record<string, (size: number) => Graphics> = {
    play: playIcon,
    pause: pauseIcon,
    plus: plusIcon,
    minus: minusIcon,
    close: closeIcon,
    send: sendIcon,
    check: checkIcon,
    refresh: refreshIcon,
    menu: menuIcon,
    undo: undoIcon,
    settings: gearIcon,
    'chevron-down': (s) => chevronIcon(s, 'down'),
    'chevron-up': (s) => chevronIcon(s, 'up'),
    'chevron-left': (s) => chevronIcon(s, 'left'),
    'chevron-right': (s) => chevronIcon(s, 'right'),
};

/** Icon asset: built-in name, asset alias / URL, or Texture. */
export type IconAsset = string | Texture;

/**
 * Create the display object for an icon asset, centered on (0, 0), `size` px.
 * Returns null if the asset can't be resolved (not loaded).
 */
export function createIconView(asset: IconAsset | null, size: number, assets: AssetResolver): Container | null {
    if (asset === null) return null;
    if (typeof asset === 'string' && BUILTIN_ICONS[asset]) return BUILTIN_ICONS[asset](size);
    const texture = asset instanceof Texture ? asset : assets.texture(asset);
    if (!texture) return null;
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.scale.set(size / Math.max(texture.width, texture.height));
    return sprite;
}
