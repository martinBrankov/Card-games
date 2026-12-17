export function loadingIconUrl() {
    const icon = document.querySelector<HTMLElement>('[data-loading-icon]');
    return icon?.style.backgroundImage.match(/^url\(["']?(.+?)["']?\)$/)?.[1];
}

/** A shared, high-DPI frame ornament. Reuse the game's loading illustration
 * without holding up startup. The engraved star also works offline. */
export function dialogCrest(onReady?: () => void) {
    const canvas = document.createElement('canvas');
    canvas.width = 780;
    canvas.height = 192;
    const c = canvas.getContext('2d')!;
    c.scale(3, 3);
    c.translate(130, 32);
    const gold = c.createLinearGradient(0, -26, 0, 27);
    for (const [stop, color] of [[0, '#fff3ba'], [0.26, '#c48231'], [0.48, '#ffe29a'], [0.69, '#a46020'], [1, '#ffe9a7']] as const)
        gold.addColorStop(stop, color);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const ink = '#382010';
    function relief(path: Path2D, width: number) {
        c.strokeStyle = ink;
        c.lineWidth = width + 1.6;
        c.stroke(path);
        c.strokeStyle = gold;
        c.lineWidth = width;
        c.stroke(path);
    }

    // Mirror two laurel sprays and taper the engraved lines towards the corners.
    for (const sign of [-1, 1]) {
        c.save();
        c.scale(sign, 1);
        relief(new Path2D('M20 17 Q40 17 64 9 L115 9 M46 18 Q61 13 74 13 L94 13'), 1.4);
        for (let i = 0; i < 5; i++) {
            c.save();
            c.translate(24 + i * 6.7, 16 - i * 1.3);
            c.rotate(i * 0.13);
            const leaf = new Path2D('M0 0 Q-1 -8 6 -13 Q8 -5 0 0Z');
            c.fillStyle = gold;
            c.fill(leaf);
            c.strokeStyle = ink;
            c.lineWidth = 0.7;
            c.stroke(leaf);
            c.restore();
        }
        const diamond = new Path2D('M112 9 L119 5 L126 9 L119 13 Z');
        c.fillStyle = gold;
        c.fill(diamond);
        c.strokeStyle = ink;
        c.lineWidth = 1;
        c.stroke(diamond);
        c.restore();
    }

    const ring = new Path2D();
    ring.arc(0, 0, 25, 0, Math.PI * 2);
    c.fillStyle = '#122138';
    c.fill(ring);
    relief(ring, 3);
    const rim = new Path2D();
    rim.arc(0, 0, 21.5, 0, Math.PI * 2);
    relief(rim, 1);
    c.fillStyle = gold;
    c.fill(new Path2D('M0 -16 L4 -4 L15 0 L4 4 L0 16 L-4 4 L-15 0 L-4 -4 Z'));

    const url = loadingIconUrl();
    if (url) {
        const image = new Image();
        image.onload = () => {
            const side = Math.min(image.width, image.height);
            c.save();
            c.beginPath();
            c.arc(0, 0, 21, 0, Math.PI * 2);
            c.clip();
            c.imageSmoothingQuality = 'high';
            c.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, -21, -21, 42, 42);
            c.restore();
            onReady?.();
        };
        image.src = url;
    }
    return canvas;
}
