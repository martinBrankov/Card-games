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
    const add = (parent: HTMLElement, tag: string, text = '') => {
        const item = document.createElement(tag);
        item.textContent = text;
        parent.append(item);
        return item;
    };
    add(panel, 'h2', game.name);
    const bar = add(panel, 'div');
    bar.className = 'guide-bar';
    const tabs = add(bar, 'div');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', game.name);
    const pages = ['Игра', 'Правила'].map((name, index) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.textContent = name;
        tab.id = 'guide-tab-' + index;
        tab.setAttribute('role', 'tab');
        tabs.append(tab);
        const page = add(panel, 'div');
        page.id = index ? 'guide-rules' : 'guide-info';
        page.setAttribute('role', 'tabpanel');
        page.setAttribute('aria-labelledby', tab.id);
        page.tabIndex = 0;
        tab.setAttribute('aria-controls', page.id);
        tab.onclick = () => select(index);
        return { tab, page };
    });
    function select(index: number) {
        pages.forEach(({ tab, page }, i) => {
            tab.setAttribute('aria-selected', String(i === index));
            tab.tabIndex = i === index ? 0 : -1;
            page.hidden = i !== index;
        });
    }
    tabs.onkeydown = event => {
        const current = pages.findIndex(({ page }) => !page.hidden);
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? pages.length - 1
            : event.key === 'ArrowRight' ? (current + 1) % pages.length
            : event.key === 'ArrowLeft' ? (current + pages.length - 1) % pages.length : -1;
        if (index < 0) return;
        event.preventDefault();
        event.stopPropagation();
        select(index);
        pages[index].tab.focus();
    };
    select(0);
    open(true);

    const action = (name: string, path: string, run: () => void) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
        const label = (title: string) => {
            button.title = title;
            button.setAttribute('aria-label', title);
        };
        label(name);
        button.onclick = run;
        bar.append(button);
        return label;
    };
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
    const full = byId<HTMLButtonElement>('fullscreen');
    if (!full.hidden) {
        const label = action(full.title, 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6', () => full.click());
        new MutationObserver(() => label(full.title)).observe(full, { attributeFilter: ['title'] });
    }
    action('Към лобито', 'M2 11l10-9 10 9M5 9v12h5v-7h4v7h5V9', () => byId('back').click());

    const [info, details] = pages;
    add(info.page, 'p', game.description);
    if (game.deck) {
        add(info.page, 'h3', 'Тесте');
        add(info.page, 'p', { '9-A': '24 карти · от 9 до асо', '7-A': '32 карти · от 7 до асо', full: '52 карти · от 2 до асо' }[game.deck]);
    }
    const rules = add(details.page, 'ol');
    for (const rule of game.rules) add(rules, 'li', rule);
}
