import type { GameId } from './core/game/catalog';
import './desktop.css';

// The loader plugin selects and packages one image per game.
declare const __PLAY_BACKGROUNDS__: Record<GameId, string>;

// Keep the same portrait stage and controls. The side columns only use the space left over.
export function playScenery(id: GameId, ads = false) {
    const params = new URLSearchParams(location.search);
    const scene = document.createElement('div');
    scene.className = 'play-scenery';
    scene.setAttribute('aria-hidden', 'true');
    // Bundled CSS lives in assets/. Resolve against the page, including any deployment subdirectory.
    const art = new URL('.' + __PLAY_BACKGROUNDS__[id], document.baseURI);
    scene.style.setProperty('--art', `url("${art.href}")`);
    if (ads && params.get('ads') !== 'off') {
        // Layout preview only. No display ad requests or changes to the H5 break placements.
        scene.classList.toggle('preview-ads', params.get('adPreview') === '1');
        for (const side of ['left', 'right']) {
            const column = document.createElement('div');
            column.className = 'ad-column ' + side;
            const slot = document.createElement('div');
            slot.id = 'ad-' + side;
            slot.className = 'ad-slot';
            column.append(slot);
            scene.append(column);
        }
    }
    document.body.prepend(scene);
}
