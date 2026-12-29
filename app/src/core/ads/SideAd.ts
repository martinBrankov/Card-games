import type { GoogleAds } from './GoogleAds';
import type { HouseBreak } from './HouseBreak';

/** Google asks for this much between a game and an ad, against taps by mistake. */
const FROM_GAME = 150;
/** The frame around the ad and the space to the edge of the window (desktop.css: .side-ad). */
const FRAME = { width: 40, height: 66 };
/** AdSense sizes, the best first. */
const SIZES = [[300, 600], [160, 600], [300, 250]] as const;

type Size = (typeof SIZES)[number];

/** The largest ad for a free column of `width` × `height` beside the game, or null. */
export function sideAdSize(width: number, height: number): Size | null {
    return SIZES.find(([w, h]) => w + FROM_GAME + FRAME.width <= width && h + FRAME.height <= height) ?? null;
}

/**
 * The ad to the right of the game on a computer, in a brass frame like the game's: Google's, else our own.
 * It comes after the game has started and stays the same until the page is left.
 */
export function mountSideAd(ads: GoogleAds, house: HouseBreak): void {
    const column = document.createElement('div');
    column.className = 'side-ad-column';
    const box = document.createElement('aside');
    box.className = 'side-ad';
    box.setAttribute('aria-label', 'Реклама');
    column.append(box);
    document.body.append(column);

    let shown: Size | null = null;
    let google = false;
    const ours = () => {
        google = false;
        const link = house.link('side-ad');
        if (link) box.replaceChildren(link);
        else {
            watch.disconnect();
            column.remove();
        }
    };
    const fit = () => {
        const size = sideAdSize(column.clientWidth, column.clientHeight);
        // An ad of Google's keeps its size; it only makes room when the window gets too small for it.
        if (shown && google) {
            const [w, h] = shown;
            box.hidden = w + FROM_GAME + FRAME.width > column.clientWidth || h + FRAME.height > column.clientHeight;
            return;
        }
        box.hidden = !size;
        if (!size || size === shown) return;
        const first = !shown;
        shown = size;
        box.style.setProperty('--w', size[0] + 'px');
        box.style.setProperty('--h', size[1] + 'px');
        box.dataset.size = size.join('x');
        if (!first) return;
        google = true;
        void ads.display(box, size).then((filled) => {
            if (!filled) {
                ours();
                fit();
            }
        });
    };
    const watch = new ResizeObserver(fit);
    void house.ready.then(() => watch.observe(column));
}
