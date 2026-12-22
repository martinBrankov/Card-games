import { effectColors, type Look } from './glassStyles';
import type { GlassPanes } from './glass';
import type { GlassLook } from './look';

const layers = new WeakMap<HTMLCanvasElement, { panes: GlassPanes; width: number; height: number }>();

// HUDs paint captions into transparent canvases. Their masks belong above the
// scene texture but below that canvas. Account for both DPR and HUD transforms.
export function beginGlassFrame(canvas: HTMLCanvasElement, panes: GlassPanes, width: number, height: number) {
    panes.reset();
    layers.set(canvas, { panes, width, height });
}

export function glassButton(c: CanvasRenderingContext2D, glass: GlassLook, x: number, y: number, w: number, h: number, active = false) {
    const layer = layers.get(c.canvas);
    if (layer) {
        const { a, d, e, f } = c.getTransform();
        const sx = layer.width / c.canvas.width, sy = layer.height / c.canvas.height;
        layer.panes.show((a * x + e) * sx, (d * y + f) * sy, a * w * sx, d * h * sy, active ? 'pressed' : 'normal');
        return active ? glass.styles.active.pressed.text : glass.preset.text;
    }
    const look = active ? glass.styles.active.pressed : glass.preset;
    canvasGlass(c, x, y, w, h, look);
    return look.text;
}

// The HUD canvas is transparent over the blurred 3D scene.
export function canvasDialog(c: CanvasRenderingContext2D, glass: GlassLook, x: number, y: number, w: number, h: number) {
    c.save();
    c.shadowColor = 'transparent';
    const sheen = c.createLinearGradient(0, y, 0, y + h);
    const grey = Math.round(glass.preset.white * .55);
    sheen.addColorStop(0, 'rgba(86,86,86,.74)');
    sheen.addColorStop(.5, 'rgba(' + grey + ',' + grey + ',' + grey + ',.72)');
    sheen.addColorStop(1, 'rgba(60,60,60,.74)');
    c.fillStyle = sheen;
    c.beginPath();
    c.roundRect(x, y, w, h, glass.preset.radius);
    c.fill();
    c.strokeStyle = '#ffffffab';
    c.lineWidth = 1;
    c.stroke();
    c.restore();
}

// Standalone 2D players and opaque modal cards have no underlying Pixi layer.
export function canvasGlass(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, look: Look) {
    c.save();
    const sheen = c.createLinearGradient(0, y, 0, y + h);
    c.globalAlpha *= look.opacity / 100;
    const white = look.white / 100;
    const stop = (extra: number) => 'rgba(255,255,255,' + Math.min(1, white + extra) + ')';
    sheen.addColorStop(0, stop(.26));
    sheen.addColorStop(.5, stop(0));
    sheen.addColorStop(1, stop(.15));
    c.beginPath();
    c.roundRect(x, y, w, h, look.radius);
    c.clip();
    if ('filter' in c) {
        c.save();
        c.resetTransform();
        c.filter = 'blur(' + look.blur + 'px)';
        c.drawImage(c.canvas, 0, 0);
        c.restore();
    }
    c.fillStyle = sheen;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#ffffffed';
    c.stroke();
    c.restore();
}
/** The look of a caption on a glass button, pressed or not. */
export function captionInk(glass: GlassLook, pressed = false) {
    return pressed ? glass.styles.active.pressed : glass.preset;
}

export function paintCaption(c: CanvasRenderingContext2D, look: Look, text: string, x: number, y: number, max?: number) {
    const colors = effectColors(look);
    const scale = Math.abs(c.getTransform().a);
    c.save();
    c.globalAlpha *= look.textAlpha / 100;
    c.shadowColor = 'transparent';
    if (look.strokeWidth && look.strokeAlpha) {
        c.strokeStyle = colors.stroke + Math.round(255 * look.strokeAlpha / 100).toString(16).padStart(2, '0');
        c.lineWidth = look.strokeWidth / 10;
        c.lineJoin = 'round';
        c.strokeText(text, x, y, max);
    }
    c.fillStyle = look.text;
    c.shadowColor = colors.shadow + Math.round(255 * look.shadowAlpha / 100).toString(16).padStart(2, '0');
    c.shadowBlur = scale * look.shadowBlur;
    c.shadowOffsetX = scale * look.shadowX;
    c.shadowOffsetY = scale * look.shadowY;
    c.fillText(text, x, y, max);
    c.restore();
}
