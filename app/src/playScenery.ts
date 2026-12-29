import { sidePanel } from './core/sidePanel';
import type { GameId, GameInfo } from './core/game/catalog';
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

export function gameGuide(game: GameInfo) {
    const { panel } = sidePanel('right', 'Правила и информация');
    const add = (tag: string, text: string) => {
        const item = document.createElement(tag);
        item.textContent = text;
        panel.append(item);
        return item;
    };
    add('small', 'За играта');
    add('h2', game.name);
    add('p', game.description);
    add('h3', 'Правила');
    const rules = add('ol', '');
    for (const rule of game.rules) {
        const item = document.createElement('li');
        item.textContent = rule;
        rules.append(item);
    }
    if (game.deck) {
        add('h3', 'Тесте');
        add('p', { '9-A': '24 карти · от 9 до асо', '7-A': '32 карти · от 7 до асо', full: '52 карти · от 2 до асо' }[game.deck]);
    }
    add('h3', 'На компютър');
    add('p', 'F11 за цял екран · Esc за затваряне на този панел, когато е на фокус.');
}
