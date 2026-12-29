import { loadPackManifest } from './game/assetPacks';
import { loadingIconUrl } from './dialogCrest';

async function artwork(url?: string) {
    if (!url) return;
    const image = new Image();
    image.src = url;
    return image.decode().then(() => image, () => undefined);
}

/** Draw at 4x so the same lettering stays crisp in both canvas players and Pixi. `glass`: lettering only, no plate. */
export async function titleLogo(name: string, glass = false) {
    const [frame, icon] = await Promise.all([
        glass ? undefined : loadPackManifest('gold').then((gold) => artwork(gold.urls.headerTitlePlate), () => undefined),
        artwork(loadingIconUrl()),
    ]);
    const canvas = document.createElement('canvas');
    canvas.className = 'title-logo';
    canvas.setAttribute('aria-label', name);
    canvas.width = 768;
    canvas.height = 160;
    const c = canvas.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    if (frame) c.drawImage(frame, 0, 10, 768, 140);
    else if (!glass) {
        c.fillStyle = '#091125';
        c.beginPath();
        c.roundRect(10, 12, 748, 136, 50);
        c.fill();
    }
    const gold = c.createLinearGradient(0, 28, 0, 132);
    gold.addColorStop(0, '#ffdc87');
    gold.addColorStop(0.38, '#fff5ce');
    gold.addColorStop(0.78, '#ffcf77');
    gold.addColorStop(1, '#c78030');
    if (icon) {
        const side = Math.min(icon.width, icon.height);
        c.save();
        c.beginPath();
        c.arc(87, 80, 71, 0, Math.PI * 2);
        c.strokeStyle = '#301500';
        c.lineWidth = 16;
        c.stroke();
        c.strokeStyle = gold;
        c.lineWidth = 10;
        c.stroke();
        c.clip();
        c.fillStyle = '#101623';
        c.fill();
        c.drawImage(icon, (icon.width - side) / 2, (icon.height - side) / 2, side, side, 16, 9, 142, 142);
        c.restore();
    }
    const title = name.toLocaleUpperCase('bg');
    const width = icon ? 526 : 620;
    const x = icon ? 433 : 384;
    c.font = 'bold 88px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = gold;
    c.shadowColor = '#000b';
    c.shadowBlur = 12;
    c.shadowOffsetY = 4;
    const lettering = (line: string, y: number) => {
        if (glass) {
            c.lineJoin = 'round';
            c.lineWidth = 6;
            c.strokeStyle = '#381808b0';
            c.strokeText(line, x, y, width);
        }
        c.fillText(line, x, y, width);
    };
    const measure = (line: string) => c.measureText(line).width;
    if (measure(title) > width * 1.65 && title.includes(' ')) {
        const words = title.split(' ');
        const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
        const longest = (lines: string[]) => Math.max(...lines.map(measure));
        const lines = splits.sort((a, b) => longest(a) - longest(b))[0];
        c.font = 'bold 49px Georgia, serif';
        lines.forEach((line, i) => lettering(line, 58 + i * 49));
    } else {
        c.font = 'bold ' + Math.max(60, Math.min(88, 88 * width / measure(title))) + 'px Georgia, serif';
        lettering(title, 85);
    }
    return canvas;
}
