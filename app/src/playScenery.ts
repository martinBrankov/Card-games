import { sidePanel } from './core/sidePanel';
import type { GameId, GameInfo } from './core/game/catalog';
import { byId, menuRestart } from './playControls';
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
    const { panel, open } = sidePanel('right', 'Меню и правила');
    const add = (tag: string, text: string) => {
        const item = document.createElement(tag);
        item.textContent = text;
        panel.append(item);
        return item;
    };
    add('small', 'Меню на играта');
    add('h2', game.name);
    const actions = add('div', '');
    actions.className = 'guide-actions';
    const action = (name: string, path: string, run: () => void) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
        const label = document.createElement('span');
        label.textContent = name;
        button.append(label);
        button.onclick = run;
        actions.append(button);
        return label;
    };
    action('Продължи', 'M6 3l14 9-14 9z', () => open(false));
    const restart = menuRestart;
    if (restart) {
        action('Нова игра', 'M3 10a9 9 0 1 1 2 8M3 4v6h6', () => {
            open(false);
            restart();
        });
    } else {
        action('Меню на играта', 'M3 5h18M3 12h18M3 19h18', () => {
            open(false);
            byId('game-menu').click();
        });
    }
    const details = add('div', '');
    details.id = 'guide-rules';
    details.hidden = true;
    const rulesLabel = action('Правила', 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14', () => {
        details.hidden = !details.hidden;
        toggle.setAttribute('aria-expanded', String(!details.hidden));
        if (!details.hidden) details.scrollIntoView({ block: 'nearest' });
    });
    const toggle = rulesLabel.parentElement!;
    toggle.setAttribute('aria-controls', details.id);
    toggle.setAttribute('aria-expanded', 'false');
    const full = byId<HTMLButtonElement>('fullscreen');
    if (!full.hidden) {
        const label = action(full.title, 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6', () => full.click());
        new MutationObserver(() => { label.textContent = full.title; }).observe(full, { attributeFilter: ['title'] });
    }
    action('Към лобито', 'M2 11l10-9 10 9M5 9v12h5v-7h4v7h5V9', () => byId('back').click());
    add('p', game.description);
    details.append(add('h3', 'Правила'));
    const rules = add('ol', '');
    details.append(rules);
    for (const rule of game.rules) {
        const item = document.createElement('li');
        item.textContent = rule;
        rules.append(item);
    }
    if (game.deck) {
        details.append(add('h3', 'Тесте'));
        details.append(add('p', { '9-A': '24 карти · от 9 до асо', '7-A': '32 карти · от 7 до асо', full: '52 карти · от 2 до асо' }[game.deck]));
    }
}
