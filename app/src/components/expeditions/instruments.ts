type Context = CanvasRenderingContext2D;
export const stickInset = 69;
export const bottom = 75;
export const trim = '#ffda86';

export function gradient(c: Context, top: number, height: number, ...colors: string[]) {
    const paint = c.createLinearGradient(0, top, 0, top + height);
    colors.forEach((value, i) => paint.addColorStop(i / (colors.length - 1), value));
    return paint;
}

export function panel(c: Context, x: number, y: number, w: number, h: number, radius: number, active = false) {
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, radius);
    c.shadowColor = '#00000080';
    c.shadowBlur = 9;
    c.shadowOffsetY = 3;
    c.fillStyle = active ? gradient(c, y, h, '#6b5426', '#2c220f')
        : gradient(c, y, h, '#2e2d33eb', '#111014ea', '#1c1b20e8');
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = gradient(c, y, h, '#ffefbc', '#efbb5f', '#b57a32', '#ffdd91');
    c.lineWidth = radius > 40 ? 2 : 1.2;
    c.stroke();
    c.restore();
}

/** What `draw` paints around (0, 0), `size` wide, as a white icon: the picture keeps only a trace of its shading. */
export function whitened(size: number, draw: (c: Context) => void): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size * 3;
    const c = canvas.getContext('2d')!;
    c.setTransform(3, 0, 0, 3, canvas.width / 2, canvas.height / 2);
    draw(c);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = '#ffffffd9';
    c.fillRect(-size, -size, size * 2, size * 2);
    return canvas;
}

export function heading(c: Context, x: number, y: number, angle: number) {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    c.fillStyle = gradient(c, -11, 21, '#fff8c6', '#ffd360', '#e59221');
    c.beginPath();
    c.moveTo(0, -11);
    c.lineTo(9, 9);
    c.lineTo(0, 5);
    c.lineTo(-9, 9);
    c.closePath();
    c.moveTo(0, -5);
    c.lineTo(-4.6, 5);
    c.lineTo(0, 2.5);
    c.fill('evenodd');
    c.restore();
}

export function clock(c: Context, x: number, y: number, color: string) {
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.arc(0, 0, 7.3, 0, Math.PI * 2);
    c.moveTo(0, -4.5);
    c.lineTo(0, 0);
    c.lineTo(3.5, 2);
    c.lineCap = 'round';
    c.lineWidth = 1.6;
    c.strokeStyle = color;
    c.stroke();
    c.restore();
}

export function health(c: Context, left: number, y: number, width: number, fraction: number) {
    c.save();
    c.lineWidth = 6;
    c.lineCap = 'round';
    c.strokeStyle = '#ffffff38';
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(left + width, y);
    c.stroke();
    if (fraction > 0) {
        const x = left + width * fraction;
        c.strokeStyle = fraction < .35 ? '#ff6354' : '#32de96';
        c.beginPath();
        c.moveTo(left, y);
        c.lineTo(x, y);
        c.stroke();
        c.shadowBlur = 12;
        c.shadowColor = fraction < .35 ? '#ff7350' : '#54ffb2';
        c.fillStyle = '#fafff7';
        c.beginPath();
        c.arc(x, y, 3.2, 0, Math.PI * 2);
        c.fill();
    }
    c.restore();
}

export function joystick(c: Context, y: number, dx: number, dy: number) {
    c.save();
    c.translate(stickInset, y);
    c.beginPath();
    c.arc(0, 0, 49, 0, Math.PI * 2);
    c.fillStyle = gradient(c, -49, 98, '#0d0d10a8', '#2b2a308a');
    c.fill();
    c.strokeStyle = '#fff6dbcd';
    c.lineWidth = 1.3;
    c.stroke();
    for (let i = 0; i < 4; i++) {
        c.rotate(Math.PI / 2);
        c.beginPath();
        c.moveTo(0, -54);
        c.lineTo(1.6, -49);
        c.lineTo(0, -44);
        c.lineTo(-1.6, -49);
        c.fillStyle = trim;
        c.fill();
        c.beginPath();
        c.moveTo(0, -40);
        c.lineTo(4.4, -32);
        c.lineTo(-4.4, -32);
        c.fillStyle = '#fffdf5';
        c.fill();
    }
    c.translate(dx * 31, -dy * 31);
    const knob = c.createRadialGradient(0, 2, 7, 0, 0, 21);
    knob.addColorStop(0, '#b98a3ccf');
    knob.addColorStop(.85, '#ebbf66e6');
    knob.addColorStop(1, '#fff0bd');
    c.beginPath();
    c.arc(0, 0, 21, 0, Math.PI * 2);
    c.shadowColor = '#000000a0';
    c.shadowBlur = 7;
    c.fillStyle = knob;
    c.fill();
    c.strokeStyle = '#fff6dd';
    c.lineWidth = 1;
    c.stroke();
    c.restore();
}

export function anchor(c: Context, x: number, y: number, scale = 1, color?: string) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.strokeStyle = c.fillStyle = color ?? gradient(c, -18, 38, '#fff3a9', '#ffc24c', '#ce7b22');
    c.lineWidth = 2.7;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, -13, 4, 0, Math.PI * 2);
    c.moveTo(0, -9);
    c.lineTo(0, 16);
    c.moveTo(-8, -5);
    c.lineTo(8, -5);
    c.moveTo(-14, 7);
    c.quadraticCurveTo(0, 24, 14, 7);
    c.stroke();
    for (const sign of [-1, 1]) {
        c.beginPath();
        c.moveTo(sign * 15, 2);
        c.lineTo(sign * 17, 11);
        c.lineTo(sign * 10, 7);
        c.fill();
    }
    c.restore();
}
