import { sidePanel } from '../sidePanel';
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
 * Left desktop slot. Request Google once per page, then rotate sponsors on round changes.
 */
export function mountSideAd(ads: GoogleAds, house: HouseBreak): void {
    const { wing, panel, open } = sidePanel('left', 'Реклама');
    wing.classList.add('empty');
    const caption = document.createElement('span');
    caption.textContent = 'Реклама';
    const box = document.createElement('div');
    box.className = 'side-ad';
    panel.append(caption, box);
    let requested = false;
    let pending = false;
    let google: Size | null = null;
    let previous = '';

    const sponsor = () => {
        const link = house.link('side-ad', previous);
        if (!link) return;
        google = null;
        previous = link.dataset.creative ?? '';
        box.replaceChildren(link);
        wing.classList.add('sponsor');
    };

    const fit = () => {
        const width = wing.clientWidth;
        const height = wing.clientHeight;
        // A sponsor can use the whole column. A Google unit must keep its original size and clearance.
        const fits = google
            ? width >= google[0] + FROM_GAME + FRAME.width && height >= google[1] + FRAME.height
            : width >= 240 && height >= 316;
        wing.classList.toggle('empty', !fits || pending || !box.childElementCount);
        if (fits && !requested) void load(sideAdSize(width, height));
    };

    const load = async (size: Size | null) => {
        requested = pending = true;
        if (size) {
            panel.style.setProperty('--clearance', FROM_GAME + 'px');
            panel.style.setProperty('--w', size[0] + 'px');
            box.style.setProperty('--h', size[1] + 'px');
            if (await ads.display(box, size)) google = size;
        }
        if (!google) sponsor();
        pending = false;
        fit();
        open(true);
    };
    const watch = new ResizeObserver(fit);
    void house.ready.then(() => watch.observe(wing));
    // A round can be reported by both the dialog and the scene. Never refresh Google on a timer.
    let last = -Infinity;
    ads.onSideRound = () => {
        if (pending || wing.classList.contains('empty') || performance.now() - last < 750) return;
        last = performance.now();
        sponsor();
        fit();
        open(true);
    };
}
