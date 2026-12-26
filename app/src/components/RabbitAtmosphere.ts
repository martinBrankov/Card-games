import { Graphics, Sprite } from 'pixi.js';

/** The coordinates follow the painted landmarks, including the sky's parallax. */
export function atmosphere(g: Graphics, sky: Sprite, room: number, time: number, fade: number) {
    g.clear();
    g.position.set(sky.x - sky.width / 2, sky.y - sky.height);
    g.alpha = (1 - fade) * (room < 0 ? .4 : 1);
    if (!g.alpha) return;
    const forest = room < 0;
    g.scale.set(sky.width / (forest ? 1536 : 550), sky.height / (forest ? 1024 : 275));
    const stream = (x: number, y: number, w: number, h: number, drift: number, color: number) => {
        for (let i = 0; i < 24; i++) {
            const u = (time * (0.62 + (i % 5) * 0.14) + i * 0.381) % 1;
            const px = x + w * ((i * 0.61) % 1) + drift * Math.sqrt(u);
            const py = y + u * h;
            g.moveTo(px, py).lineTo(px + drift * 0.045, py + 0.105 * h)
                .stroke({ color, width: Math.max(0.65, w * 0.026), alpha: 0.7 * Math.sin(u * Math.PI), cap: 'round' });
            if (i % 3 === 0) g.circle(x + drift + w * (i / 24), y + h - h * 0.08 * u, w * 0.12 * u)
                .fill({ color, alpha: 0.42 * (1 - u) });
        }
    };
    if (forest) {
        stream(835, 558, 110, 178, -32, 0xeeffff);
        stream(507, 591, 64, 68, -14, 0xe9ffff);
        stream(464, 485, 55, 55, -7, 0xf6ffff);
        for (let i = 0; i < 4; i++) {
            const a = i * Math.PI / 2 + time * 0.61;
            const point = (r: number, w: number) => [1072 + (r * Math.cos(a) - w * Math.sin(a)) * 0.92, 386 + r * Math.sin(a) + w * Math.cos(a)];
            g.poly([...point(0, -3), ...point(111, -3), ...point(111, 3), ...point(0, 3)]).fill(0x68381a);
            g.poly([...point(22, 2), ...point(108, 2), ...point(108, 28), ...point(29, 17)])
                .fill(0xffedbf).stroke({ width: 2, color: 0x9a602b });
            for (let r = 43; r < 108; r += 20) {
                const [x, y] = point(r, 2), [ex, ey] = point(r, 13 + r * 0.13);
                g.moveTo(x, y).lineTo(ex, ey).stroke({ color: 0xba773a, width: 1.6 });
            }
        }
        g.circle(1072, 386, 11).fill(0x703419).circle(1072, 386, 5).fill(0xffc054);
        return;
    }
    if (room === 0) {
        stream(331, 105, 17, 39, 3, 0xffec6c);
        stream(354, 150, 21, 44, 5, 0xfff486);
        stream(211, 132, 10, 34, -4, 0xffe965);
        stream(235, 159, 5, 19, -3, 0xffd934);
    }
    if (room === 2) stream(258, 94, 64, 52, -2, 0xf1ffff);
    if (room === 4) {
        stream(287, 138, 29, 28, 1, 0xfff8b1);
        for (let i = 0; i < 15; i++) g.ellipse(231 + i * 5, 182 + Math.sin(i * 5 + time * 2) * 6, 4, 0.55)
            .fill({ color: 0xfffcab, alpha: 0.32 + 0.24 * Math.sin(i + time * 4) });
    }
    if (room === 3) {
        g.circle(268, 48, 41 + 3 * Math.sin(time)).fill({ color: 0xb5abff, alpha: 0.06 + 0.04 * Math.sin(time * 2) });
        const t = (time % 6) / 6;
        g.moveTo(398 - 231 * t, 3 + t * 80).lineTo(419 - 231 * t, t * 80 - 4)
            .stroke({ color: 0xffffff, width: 0.8, alpha: Math.sin(t * Math.PI) });
    }
    for (let i = 0; i < 47; i++) {
        const u = (time * (0.06 + i % 4 * 0.027) + i * 0.618) % 1;
        const x = (i * 97) % 550 + Math.sin(time + i) * 7;
        const y = room === 2 ? u * 240 : room === 3 ? (i * 71) % 102 : 208 - 166 * u;
        const color = [0xff9630, 0xe2ff6c, 0xffffff, 0xd7baff, 0xffdc62, 0x6ffaff][room];
        const alpha = Math.sin(u * Math.PI);
        if (room === 1 || room === 3) g.circle(x, y, 4).fill({ color, alpha: alpha * 0.15 });
        if (room === 5) g.circle(x, y, 1 + u * 2).stroke({ color, width: 0.5, alpha });
        else g.circle(x, y, 0.65 + i % 3 * 0.33).fill({ color, alpha });
    }
}
