/** Canvas HUDs draw into a separate transparent layer above their 3D scene. */
export function glassButton(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, gold = false) {
    c.save();
    const sheen = c.createLinearGradient(0, y, 0, y + h);
    sheen.addColorStop(0, gold ? '#ffe8ad' : '#ffffffe5');
    sheen.addColorStop(0.52, gold ? '#ffbf42f5' : '#ffffffa8');
    sheen.addColorStop(1, gold ? '#ffd06a' : '#ffffffc5');
    c.fillStyle = sheen;
    c.lineWidth = 1.5;
    c.strokeStyle = '#ffffffed';
    c.beginPath();
    c.roundRect(x, y, w, h, 12);
    c.fill();
    c.stroke();
    c.restore();
}
export const darkInk = '#14151a';
