import { WIDE_FRAME } from '../base/FrameLayout';
import type { Seat } from './rules';

/** Where the parts sit on a design frame that is scaled to fit the scene (points of the frame). */
export interface TableLayout {
    frame: { width: number; height: number };
    menu: Spot;
    title: Spot;
    /** Top right corner of the score plate. */
    score: Spot;
    trick: Spot;
    portraits: Record<Seat, Spot>;
    speech: Record<Seat, Spot>;
    /** Top centers of the hand and the two button rows. */
    hand: Spot;
    suits: Spot;
    calls: Spot;
}
export interface Spot {
    x: number;
    y: number;
}

/** Phone (portrait): the GPT design. */
export const TALL: TableLayout = {
    frame: { width: 400, height: 750 },
    menu: { x: 10, y: 8 },
    title: { x: 200, y: 30 },
    score: { x: 394, y: 6 },
    trick: { x: 200, y: 335 },
    portraits: { north: { x: 200, y: 126 }, west: { x: 56, y: 336 }, east: { x: 344, y: 336 }, south: { x: 200, y: 594 } },
    speech: { north: { x: 200, y: 227 }, west: { x: 89, y: 265 }, east: { x: 311, y: 265 }, south: { x: 200, y: 400 } },
    hand: { x: 200, y: 432 },
    suits: { x: 200, y: 644 },
    calls: { x: 200, y: 698 },
};

// Fit the taller controls below the unchanged hand and player portrait.
export const GLASS_TALL: TableLayout = {
    ...TALL,
    suits: { x: 200, y: 630 },
    calls: { x: 200, y: 696 },
};

/**
 * Desktop (landscape): the table turned on its side (board-wide@2x, same 16 : 9 shape as the frame, so the
 * frame and the picture cover the same area); menu and score in the corners outside the oval,
 * players around the felt, your hand and the buttons along the bottom.
 */
export const WIDE: TableLayout = {
    frame: WIDE_FRAME,
    menu: { x: 18, y: 14 },
    title: { x: 600, y: 34 },
    score: { x: 1184, y: 12 },
    trick: { x: 600, y: 252 },
    portraits: { north: { x: 600, y: 104 }, west: { x: 240, y: 270 }, east: { x: 960, y: 270 }, south: { x: 330, y: 462 } },
    speech: { north: { x: 600, y: 205 }, west: { x: 360, y: 260 }, east: { x: 840, y: 260 }, south: { x: 330, y: 397 } },
    hand: { x: 600, y: 350 },
    suits: { x: 600, y: 506 },
    calls: { x: 600, y: 560 },
};
