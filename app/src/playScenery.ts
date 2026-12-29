import type { GameId } from './core/game/catalog';
import './desktop.css';

// The loader plugin selects and packages one image per game.
declare const __PLAY_BACKGROUNDS__: Record<GameId, string>;

// Keep the same portrait stage and controls. The side columns only use the space left over.
export function playScenery(id: GameId) {
    const scene = document.createElement('div');
    scene.className = 'play-scenery';
    scene.setAttribute('aria-hidden', 'true');
    // Bundled CSS lives in assets/. Resolve against the page, including any deployment subdirectory.
    const art = new URL('.' + __PLAY_BACKGROUNDS__[id], document.baseURI);
    scene.style.setProperty('--art', `url("${art.href}")`);
    document.body.prepend(scene);
}
