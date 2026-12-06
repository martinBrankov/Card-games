/**
 * The banners of one kind of games on a grid of square cells (CSS grid), packed by `pack()`.
 *
 * The number of columns follows the grid's width (`COLUMNS`): 4 on a phone, 6 on a tablet, 8 on a
 * desktop – the same shapes are packed again, so a „hero“ is the whole width of a phone and half of
 * a desktop. Each tile shows the banner picture closest to its shape (`pickBanner`), or a placeholder.
 */
import { pickBanner } from '../model/banners';
import { gameUrl, type LobbyGame } from '../model/lobby';
import { pack, type Packed, type Tile } from '../model/packer';
import { h } from './dom';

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
    art: HTMLElement;
    /** URL of the picture shown; null = placeholder, undefined = nothing yet. */
    shown: string | null | undefined;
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
    ) {
        this.element = h('div', { class: 'bento' });
        for (const game of games) {
            const view = this.makeTile(game);
            this.views.set(game.id, view);
            this.element.append(view.element);
        }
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
        const style = view.element.style;
        style.gridColumn = `${tile.x + 1} / span ${tile.w}`;
        style.gridRow = `${tile.y + 1} / span ${tile.h}`;
        view.element.dataset.size = `${tile.w}x${tile.h}`;
        const aspect = (tile.w * cell + (tile.w - 1) * gap) / (tile.h * cell + (tile.h - 1) * gap);
        const banner = pickBanner(view.game.banners, aspect);
        if ((banner?.url ?? null) === view.shown) return;
        view.shown = banner?.url ?? null;
        view.art.replaceChildren();
        view.art.className = banner ? 'tile-art' : 'tile-art placeholder';
        if (banner) {
            const img = h('img', { src: banner.url, alt: '', loading: 'lazy', decoding: 'async', draggable: 'false' });
            if (view.game.focus) img.style.objectPosition = view.game.focus;
            view.art.append(img);
        }
        else view.art.append(h('span', { class: 'tile-mark', 'aria-hidden': 'true' }, view.game.mark));
    }

    private makeTile(game: LobbyGame): TileView {
        const art = h('div', { class: 'tile-art placeholder' });
        const element = h(
            'a',
            { class: 'tile', href: gameUrl(game.id, this.version), 'data-game': game.id, 'aria-label': `${game.name} – ${game.tagline}` },
            art,
            h('div', { class: 'tile-text' }, h('span', { class: 'tile-name' }, game.name), h('span', { class: 'tile-tagline' }, game.tagline)),
        );
        element.style.setProperty('--tile-color', game.color);
        return { game, element, art, shown: undefined };
    }
}
