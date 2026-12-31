/**
 * The banners of one kind of games on a grid of square cells (CSS grid), packed by `pack()`.
 *
 * The number of columns follows the grid's width (`COLUMNS`): 4 on a phone, 6 on a tablet, 8 on a
 * desktop – the same shapes are packed again, so a „hero“ is the whole width of a phone and half of
 * a desktop. Each tile shows the banner picture closest to its shape (`pickBanner`), or a placeholder;
 * its small copy when that is sharp enough for the tile's size (`pictureUrl`). The name is
 * always written, the games' logos (`<id>-logo.webp`) are not shown (Martin, 29.12.2026).
 *
 * Effects (CSS in styles.css): the tiles arrive in a wave (`Reveal`), their pictures zoom slowly and
 * a shine sweeps over them while they are on screen, they tilt towards the finger / mouse
 * (`attachTilt`), big ones (8 cells and more) get a running golden border.
 */
import { attachTilt } from '../fx/tilt';
import type { Reveal } from '../fx/reveal';
import { blurBackground, pickBanner, pictureUrl } from '../model/banners';
import { nameLines } from '../model/nameLines';
import { gameUrl, type LobbyGame } from '../model/lobby';
import { pack, type Packed, type Tile } from '../model/packer';
import { h } from './dom';
import type { InfoCards } from './InfoCards';

/** A tile of at least this many cells is „featured“ (running golden border). */
const FEATURED_CELLS = 8;

/** Columns from a grid width (px): the last entry whose `min` the width reaches. */
export const COLUMNS = [
    { min: 0, columns: 4, gap: 10 },
    { min: 600, columns: 6, gap: 12 },
    { min: 980, columns: 8, gap: 14 },
] as const;

export function gridFor(width: number): { columns: number; gap: number } {
    return [...COLUMNS].reverse().find((c) => width >= c.min) ?? COLUMNS[0];
}

interface TileView {
    game: LobbyGame;
    element: HTMLAnchorElement;
    /** The cell of the grid: the banner, its „i“ button and the text of its back. */
    box: HTMLElement;
    art: HTMLElement;
    /** URL of the picture shown; null = placeholder, undefined = nothing yet. */
    shown: string | null | undefined;
}

/** The name's lines as parts that stay whole: side by side where they fit, else one under the other. */
export function nameParts(name: string): (HTMLElement | string)[] {
    return nameLines(name).flatMap((line, i) => [i ? ' ' : '', h('span', { class: 'name-line' }, line)]);
}

export class BentoGrid {
    readonly element: HTMLElement;
    /** The last packing (for checks and the automation hook). */
    packed: Packed | null = null;
    private readonly views = new Map<string, TileView>();
    private readonly observer: ResizeObserver;

    constructor(
        private readonly games: readonly LobbyGame[],
        private readonly version: string | null,
        reveal: Reveal,
        private readonly info: InfoCards,
    ) {
        this.element = h('div', { class: 'bento' });
        games.forEach((game, i) => {
            const view = this.makeTile(game, i);
            this.views.set(game.id, view);
            this.element.append(view.box);
            reveal.watch(view.element);
            attachTilt(view.box);
        });
        this.observer = new ResizeObserver(() => this.layout());
        this.observer.observe(this.element);
    }

    /** Sets the cell size and packs again when the number of columns changed. */
    layout(): void {
        const width = this.element.clientWidth;
        if (width <= 0) return;
        const { columns, gap } = gridFor(width);
        const cell = (width - gap * (columns - 1)) / columns;
        this.element.style.setProperty('--columns', String(columns));
        this.element.style.setProperty('--gap', `${gap}px`);
        this.element.style.setProperty('--cell', `${cell}px`);
        if (this.packed?.columns === columns) return;
        this.packed = pack(
            this.games.map((g) => ({ id: g.id, shape: g.shape })),
            { columns },
        );
        for (const tile of this.packed.tiles) this.place(this.views.get(tile.id)!, tile, cell, gap);
    }

    dispose(): void {
        this.observer.disconnect();
    }

    private place(view: TileView, tile: Tile, cell: number, gap: number): void {
        const style = view.box.style;
        style.gridColumn = `${tile.x + 1} / span ${tile.w}`;
        style.gridRow = `${tile.y + 1} / span ${tile.h}`;
        view.element.dataset.size = `${tile.w}x${tile.h}`;
        view.element.classList.toggle('is-featured', tile.w * tile.h >= FEATURED_CELLS);
        const width = tile.w * cell + (tile.w - 1) * gap;
        const height = tile.h * cell + (tile.h - 1) * gap;
        const dpr = window.devicePixelRatio || 1;
        const banner = pickBanner(view.game.banners, width / height);
        const url = banner ? pictureUrl(view.game.banners, banner.kind, width, height, dpr) : null;
        if (url === view.shown) return;
        view.shown = url;
        view.art.replaceChildren();
        view.art.className = url ? 'tile-art' : 'tile-art placeholder';
        view.art.style.background = blurBackground(url && banner ? __BLURS__[view.game.id]?.[banner.kind] : undefined, view.game.focus);
        view.element.classList.remove('loaded');
        if (url) {
            const img = h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
            if (view.game.focus) {
                img.style.objectPosition = view.game.focus;
                img.style.transformOrigin = view.game.focus;
            }
            img.addEventListener('load', () => view.shown === url && view.element.classList.add('loaded'), { once: true });
            view.art.append(img);
        }
        else view.art.append(h('span', { class: 'tile-mark', 'aria-hidden': 'true' }, view.game.mark));
    }

    private makeTile(game: LobbyGame, i: number): TileView {
        const art = h('div', { class: 'tile-art placeholder' });
        const element = h(
            'a',
            { class: 'tile', href: gameUrl(game.id, this.version), 'data-game': game.id, 'data-leave': '', 'aria-label': `${game.name} – ${game.tagline}` },
            art,
            h('span', { class: 'tile-shine', 'aria-hidden': 'true' }),
            h('span', { class: 'tile-gloss', 'aria-hidden': 'true' }),
            h('span', { class: 'ring', 'aria-hidden': 'true' }),
            game.badge ? h('span', { class: 'tile-badge' }, game.badge) : null,
            h(
                'div',
                { class: 'tile-text' },
                h('span', { class: 'tile-name' }, ...nameParts(game.name)),
                h('span', { class: 'tile-tagline' }, game.tagline),
            ),
        );
        element.style.setProperty('--letters', `${Math.max(...nameLines(game.name).map((line) => line.length))}`);
        element.style.setProperty('--tile-color', game.color);
        // every tile breathes and shines on its own beat
        element.style.setProperty('--beat', `${-((i * 3.7) % 17).toFixed(1)}s`);
        element.style.setProperty('--shine-delay', `${((i * 1.3) % 9).toFixed(1)}s`);
        return { game, element, box: this.info.attach(game.id, game.name, element), art, shown: undefined };
    }
}
