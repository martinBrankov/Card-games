import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { getToken, readDataUrl } from '../model/github';
import { sceneFrameId, type DesignScene } from '../model/types';
import { PHONE } from './games';
import type { LibraryEntry } from './types';

const SCENE_DIR = 'design/data/';

/**
 * A scene on the canvas: the picture of a paused game moment, next to its game. It has no
 * live parts; comments and changes made while paused are kept for it (frame id `<game>@<scene>`).
 */
export function sceneEntry(scene: DesignScene, game: LibraryEntry): LibraryEntry {
    return {
        id: sceneFrameId(scene),
        level: 'games',
        name: scene.name,
        file: game.file,
        build() {
            const view = new Container({ label: 'scene' });
            const ready = pictureUrl(scene).then(async (url) => {
                if (!url) {
                    view.addChild(placeholder(scene.imageData === '' ? 'Снимам…' : 'Няма снимка'));
                    return;
                }
                const sprite = new Sprite(await texture(url));
                sprite.setSize(PHONE.width, PHONE.height);
                view.addChild(sprite);
            });
            return { view, width: PHONE.width, height: PHONE.height, ready };
        },
    };
}

/** The scene's picture: unsaved (data URL), on the site, or – right after a save, before the deploy – from GitHub. */
async function pictureUrl(scene: DesignScene): Promise<string | null> {
    if (scene.imageData) return scene.imageData;
    if (!scene.image) return null;
    const site = `data/${scene.image}`;
    const ok = await fetch(site, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok, () => false);
    if (ok) return site;
    const token = getToken();
    return token ? readDataUrl(token, SCENE_DIR + scene.image, 'image/webp') : null;
}

async function texture(url: string): Promise<Texture> {
    const image = new Image();
    image.src = url;
    await image.decode();
    return Texture.from(image);
}

function placeholder(text: string): Container {
    const box = new Container();
    const label = new Text({ text, style: { fontFamily: 'system-ui, sans-serif', fontSize: 16, fill: 0x8b96a3 } });
    label.anchor.set(0.5);
    label.position.set(PHONE.width / 2, PHONE.height / 2);
    box.addChild(new Graphics().rect(0, 0, PHONE.width, PHONE.height).fill(0x15181d), label);
    return box;
}
