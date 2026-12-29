import { loadPackManifest } from '../game/assetPacks';
import { adventureTheme } from './adventure';
import { FillGradient, Rectangle, Texture } from 'pixi.js';
import type { PictureQueue } from '../game/PictureQueue';
import type { CardTheme, Colours, Palette } from '../../elements/base/look';
import { card, icon, suits } from './cards';
import template from './table.html?raw';
import { emeraldPortraits, loadEmeraldFonts } from '../emeraldPack';
import './fonts.css';

function canvas(width: number, height: number) {
    const el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    return el.getContext('2d')!;
}

async function image(url: string) {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
}

/** The table's SVG symbols (card back, crest) in the colours of the table. */
export const inColours = (markup: string, p: Colours) =>
    markup.replaceAll('#092f31', p.dark).replaceAll('#0c3738', p.mid).replaceAll('#0b332d', p.dark);

// Rasterise the same suit paths, portrait cards and watermark as Belot once per page.
const defs = template.slice(template.indexOf('<defs>'), template.indexOf('</defs>') + 7);
async function svg(w: number, h: number, body: string, p: Palette) {
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${inColours(defs, p)}${body}</svg>`;
    return image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml));
}

async function deck(p: Palette) {
    const codes = suits.flatMap(s => ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].map(r => r+s));
    codes.push('back');
    const x = (i: number) => i % 9 * 204 + 2;
    const y = (i: number) => Math.floor(i / 9) * 292 + 2;
    const sheet = canvas(1836, 1752);
    const cards = codes.map((code, i) => {
        const face = code === 'back' ? '<use href="#back" width="100" height="144"/>'
            : '<rect width="100" height="144" rx="8" fill="#fffdf5" stroke="#dacfb7"/>' + card(code).replace('<svg ', '<svg width="100" height="144" ');
        return `<g transform="translate(${x(i)} ${y(i)}) scale(2)">${face}</g>`;
    });
    sheet.drawImage(await svg(1836, 1752, cards.join(''), p), 0, 0);
    const source = Texture.from(sheet.canvas, true).source;
    return new Map(codes.map((code, i) => [code, new Texture({ source, frame: new Rectangle(x(i), y(i), 200, 288) })]));
}

async function felt(p: Palette) {
    const c = canvas(800, 1440);
    c.save();
    c.scale(1, 1.8);
    const grad = c.createRadialGradient(400,370,0,400,370,550);
    grad.addColorStop(0, p.light);
    grad.addColorStop(.44, p.mid);
    grad.addColorStop(1, p.dark);
    c.fillStyle = grad;
    c.fillRect(0,0,800,800);
    c.restore();
    const grain = c.getImageData(0,0,800,1440);
    for (let i=0; i<grain.data.length; i+=4) {
        const d = Math.random()*9-4.5;
        for (let j=0; j<3; j++) grain.data[i+j] += d;
    }
    c.putImageData(grain,0,0);
    c.strokeStyle = '#e3c27255';
    c.lineWidth = 2;
    for (const extra of [0,11]) {
        c.beginPath();
        c.roundRect(76-extra, 242-extra, 648+extra*2, 946+extra*2, 312+extra);
        c.stroke();
        c.strokeStyle = '#f4d78126';
    }
    const crest = template.split('class="crest">')[1].split('</div>')[0];
    c.globalAlpha = .18;
    c.drawImage(await svg(400,400,crest.replaceAll('currentColor','#e6cf94'),p),160,475,480,480);
    return Texture.from(c.canvas, true);
}

/** With `pictures` the sheet is downloaded only when a portrait is on the screen (most games show none), else at once. */
async function portraits(pictures?: PictureQueue) {
    let sheet: Promise<HTMLImageElement> | undefined;
    const load = () => (sheet ??= emeraldPortraits().then(image).catch((error: unknown) => {
        sheet = undefined; // tried again
        throw error;
    }));
    return new Map(await Promise.all(['Partner','Left','Right','Player'].map(async (role,i) => {
        const c = canvas(240,240);
        const texture = Texture.from(c.canvas,true);
        const paint = async () => {
            const img = await load();
            c.drawImage(img, (i%2)*img.width/2, Math.floor(i/2)*img.height/2, img.width/2,img.height/2,0,0,240,240);
            texture.source.update();
        };
        if (pictures) pictures.add(texture.source, paint, 'portraits', true);
        else await paint();
        return ['avatar'+role, texture] as const;
    })));
}

// Same row-major atlas order as the mission buttons. No extra download for other games.
const adventures = ['savanna','wild-west','star-voyage','last-light','eagle-flight','ridge-rally',
    'my-kingdom','lost-island','reef-hunter','dino-valley','dragon-rider'];
async function title(name: string, p: Palette, gameId: string) {
    await loadEmeraldFonts();
    const mark = await svg(100,100,'<use href="#mark"/>',p);
    const c = p.adventure ? canvas(960, 208) : canvas(768, 160);
    c.font = '700 110px EmeraldLora, serif';
    c.fillStyle = '#fff2ce';
    c.textBaseline = 'middle';
    const words = name.toUpperCase();
    let titleCenterY = 0.5;
    const badge = p.adventure ? canvas(120, 120) : canvas(100, 100);
    if (p.adventure) {
        const index = adventures.indexOf(gameId);
        const atlas = index < 0 ? undefined : await image('./asset-packs/adventures/art/icons.webp').catch(() => undefined);
        c.translate(480, 62);
        c.textAlign = 'center';
        c.font = '700 83px EmeraldLora, serif';
        // Use cap height so accents and descenders do not move the whole row.
        const metrics = c.measureText('Н');
        titleCenterY = (62 + 94 + (metrics.actualBoundingBoxDescent - metrics.actualBoundingBoxAscent) / 2) / c.canvas.height;
        c.lineJoin = 'round';
        // Soften only the backing, then taper it before the texture boundary on long titles.
        c.save();
        c.filter = 'blur(10px)';
        c.strokeStyle = p.pauses ? '#001021c0' : '#08080ade';
        c.lineWidth = 19;
        c.strokeText(words, 0, 97, 924);
        c.filter = 'none';
        c.resetTransform();
        c.globalCompositeOperation = 'destination-in';
        for (const [x, y] of [[c.canvas.width, 0], [0, c.canvas.height]]) {
            const fade = c.createLinearGradient(0, 0, x, y);
            const edge = 24 / (x + y);
            fade.addColorStop(0, 'transparent');
            fade.addColorStop(edge, '#000');
            fade.addColorStop(1 - edge, '#000');
            fade.addColorStop(1, 'transparent');
            c.fillStyle = fade;
            c.fillRect(0, 0, c.canvas.width, c.canvas.height);
        }
        c.restore();
        c.strokeStyle = p.pauses ? '#0417289c' : '#0a0a0ca8';
        c.lineWidth = 4;
        c.shadowColor = '#000a';
        c.shadowBlur = 9;
        c.shadowOffsetY = 3;
        c.strokeText(words, 0, 94, 924);
        c.fillText(words, 0, 94, 924);
        const gold = c.createLinearGradient(0, -44, 0, 50);
        gold.addColorStop(0, '#fff3ac');
        gold.addColorStop(.54, '#ffd677');
        gold.addColorStop(1, '#be7025');
        c.fillStyle = c.strokeStyle = gold;
        c.shadowBlur = 7;
        for (const sign of [-1, 1]) {
            c.beginPath();
            c.moveTo(sign * 62, -7);
            c.lineTo(sign * 236, 0);
            c.lineTo(sign * 62, 7);
            c.fill();
        }
        // A separate transparent emblem keeps the title's text and shadow out of the menu.
        badge.translate(60, 60);
        badge.fillStyle = badge.strokeStyle = gold;
        if (atlas) badge.drawImage(atlas, index % 4 * 128, Math.floor(index / 4) * 128, 128, 128, -56, -56, 112, 112);
        else if (gameId === 'pirate-seas') {
            badge.lineWidth = 6;
            badge.lineCap = 'round';
            badge.beginPath();
            for (let i = 0; i < 8; i++) {
                badge.rotate(Math.PI / 4);
                badge.moveTo(0, 0);
                badge.lineTo(0, 53);
            }
            badge.moveTo(38, 0);
            badge.arc(0, 0, 38, 0, Math.PI * 2);
            badge.stroke();
            badge.beginPath();
            badge.arc(0, 0, 11, 0, Math.PI * 2);
            badge.fill();
        } else if (!p.pauses) badge.drawImage(mark, -46, -52, 92, 92);
        else {
            badge.beginPath();
            badge.moveTo(0, -46);
            badge.lineTo(38, 0);
            badge.lineTo(0, 46);
            badge.lineTo(-38, 0);
            badge.closePath();
            badge.fill();
        }
        c.drawImage(badge.canvas, -60, -60);
    } else {
        const scale = Math.min(1, 750/(c.measureText(words).width+132));
        c.translate(384,80);
        c.scale(scale,scale);
        c.translate(-(c.measureText(words).width+132)/2,0);
        badge.drawImage(mark, 0, 0);
        c.drawImage(mark,0,-55,110,110);
        c.fillText(words,132,5);
    }
    const icons = new Map<string, Texture>();
    const ids = ['play','rules','renew','full','shrink','share'];
    if (p.adventure) ids.push('home', 'sound');
    await Promise.all(ids.map(async id => {
        const glyph = canvas(64,64);
        glyph.drawImage(await svg(64,64,icon(id).replace('currentColor','#ffffff'),p),0,0);
        icons.set(id, Texture.from(glyph.canvas, true));
    }));
    if (gameId === 'pinball') {
        const artwork = await loadPackManifest('gold').then(pack => image(pack.urls.pinballTitle)).catch(() => undefined);
        if (artwork) {
            // Classic lettering and stars sit on the centre line, without a crest above them.
            titleCenterY = 0.5;
            c.canvas.width = artwork.width;
            c.canvas.height = artwork.height;
            c.drawImage(artwork, 0, 0);
        }
    }
    return { title: c.canvas, titleCenterY, mark: Texture.from(badge.canvas, true), icons };
}

/** The Emerald table of a play page: Belot's deck, felt, portraits, crest and icons drawn in `palette`. */
export async function prepareTable(palette: Palette, name: string, gameId = '', pictures?: PictureQueue): Promise<CardTheme> {
    const [surface, cards, faces, logo, world] = await Promise.all([
        felt(palette), deck(palette), portraits(pictures), title(name, palette, gameId),
        palette.adventure ? adventureTheme(gameId, palette.world) : undefined,
    ]);
    if (world) return { palette, felt: surface, deck: cards, portraits: faces, ...world, ...logo };
    const dialog = new FillGradient({
        type: 'linear', textureSpace: 'local', start: { x: .22, y: -.1 }, end: { x: .78, y: 1.1 },
        colorStops: palette.dialog.map((color,i) => ({ color, offset: [0,.62,1][i] })),
    });
    return { palette, felt: surface, deck: cards, portraits: faces, dialog, ...logo };
}
