/**
 * The back of the banners: description, rules and history of a game.
 *
 * The texts are in index.html from the start (site/build.mjs `lobbyAbout`), so search engines read them without
 * scripts; `attach` moves each one behind its banner on „Всички“, where it stays in the page while the banner shows
 * its face (`hidden="until-found"`: no layout cost, and the browser's „find in page“ still finds it and turns the banner).
 *
 * The „i“ button turns the banner over. A banner on a phone is too small to read on, so it grows to a card in the
 * middle of the screen while it turns; closing (✕, Esc, a tap beside it) turns it back into its place.
 */
import { reducedMotion } from '../fx/motion';
import { h } from './dom';

const TURN_MS = 760;
const EASING = 'cubic-bezier(0.5, 0.05, 0.25, 1)';

export class InfoCards {
    private readonly texts = new Map<string, HTMLElement>();
    private busy = false;

    constructor(source: ParentNode = document) {
        source.querySelectorAll<HTMLElement>('[data-about]').forEach((text) => this.texts.set(text.dataset.about!, text));
    }

    /** A box for a banner with its „i“ button; the first box of a game also takes the game's text. */
    attach(id: string, name: string, tile: HTMLAnchorElement): HTMLElement {
        const box = h('div', { class: 'tile-box' });
        // the box stays still and feels the pointer (fx/tilt.ts); what is in `turn` tilts together
        const turn = h('div', { class: 'tile-turn' }, tile);
        box.append(turn);
        const text = this.texts.get(id);
        if (!text) return box;
        const icon = h('span', { 'aria-hidden': 'true' });
        icon.innerHTML = `<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor">
            <circle cx="6.3" cy="1.6" r="1.6"/>
            <path d="M1.5 6.3Q4 4.5 6 4.5Q7.5 4.5 6.9 6.5L5.1 12Q5 13 8.5 11.3L8.5 12.2Q6 14 3.8 14Q1.5 14 2.2 11.9L4 6.4Q4.2 5.9 1.5 7.2Z"/>
        </svg>`;
        const button = h('button', { class: 'tile-info', type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `Описание, правила и история: ${name}` }, icon);
        button.addEventListener('click', () => this.open(text, tile, button));
        turn.append(button);
        if (!text.closest('.tile-box')) {
            turn.append(text);
            // the browser shows the found text right after this event: turn the banner once it is done
            text.addEventListener('beforematch', () => setTimeout(() => this.open(text, tile, button)));
        }
        return box;
    }

    /** Removes the texts of games the lobby does not show. */
    drop(): void {
        document.getElementById('game-about')?.remove();
    }

    private open(text: HTMLElement, tile: HTMLAnchorElement, button: HTMLElement): void {
        if (this.busy || document.querySelector('.flip')) return;
        const home = text.parentElement!;
        const face = h('div', { class: `${tile.className} flip-face`, 'aria-hidden': 'true' });
        face.classList.remove('pending', 'arrive', 'in-view');
        face.style.cssText = tile.style.cssText;
        face.style.gridArea = '';
        face.append(...[...tile.cloneNode(true).childNodes]);
        const close = h('button', { class: 'flip-close', type: 'button', 'aria-label': 'Затвори' });
        const back = h('div', { class: 'flip-back' }, close);
        const inner = h('div', { class: 'flip-inner' }, face, back);
        const card = h('div', { class: 'flip-card' }, inner);
        const dialog = h('dialog', { class: 'flip', 'aria-label': button.getAttribute('aria-label') }, card);
        text.querySelector<HTMLAnchorElement>('.about-play')?.setAttribute('href', tile.getAttribute('href')!);
        back.append(text);
        text.removeAttribute('hidden');
        document.body.append(dialog);
        dialog.showModal();
        text.querySelector('.about-body')?.scrollTo(0, 0);
        const full = card.getBoundingClientRect();
        back.style.setProperty('--full', `${full.width}px`);

        /** Card and face from the banner's place (0) to the middle of the screen, turned over (1). */
        const turn = async (forward: boolean) => {
            if (reducedMotion()) return;
            const from = tile.getBoundingClientRect();
            const x = from.left + from.width / 2 - (full.left + full.width / 2);
            const y = from.top + from.height / 2 - (full.top + full.height / 2);
            const options: KeyframeAnimationOptions = { duration: TURN_MS, easing: EASING, fill: 'both', direction: forward ? 'normal' : 'reverse' };
            const moves = [
                card.animate([{ translate: `${x}px ${y}px`, width: `${from.width}px`, height: `${from.height}px` }, { translate: '0px 0px', width: `${full.width}px`, height: `${full.height}px` }], options),
                inner.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], options),
            ];
            await Promise.all(moves.map((m) => m.finished)).catch(() => undefined);
            if (forward) moves.forEach((m) => m.cancel());
        };
        const shut = async () => {
            if (this.busy) return;
            this.busy = true;
            dialog.classList.remove('is-open');
            dialog.classList.add('is-closing');
            await turn(false);
            dialog.close();
        };
        dialog.addEventListener('close', () => {
            text.setAttribute('hidden', 'until-found');
            home.append(text);
            tile.classList.remove('turned');
            dialog.remove();
            this.busy = false;
            button.focus({ preventScroll: true });
        });
        dialog.addEventListener('cancel', (e) => {
            e.preventDefault();
            void shut();
        });
        dialog.addEventListener('click', (e) => {
            if (e.target === dialog || e.target === close) void shut();
        });

        this.busy = true;
        tile.classList.add('turned');
        void turn(true).then(() => {
            if (!dialog.open) return;
            // flat again: no 3D layer under the text, so it stays sharp and scrolls well
            dialog.classList.add('is-open');
            this.busy = false;
        });
    }
}
