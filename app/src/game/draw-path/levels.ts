/** The eight pages of „Начертай пътя“ (pure data): where the ball starts and which way it is pushed, the cup, walls, spikes, the ink. */
import type { Vec } from '../physics/vec';

/** A wall (a box, optionally turned). */
export interface Wall {
    x: number;
    y: number;
    w: number;
    h: number;
    angle?: number;
}

export interface DrawLevel {
    name: string;
    /** The ball's start and the push it gets (−1 left, 1 right). */
    ball: Vec;
    push: number;
    /** The cup: the middle of its floor. */
    cup: Vec;
    walls: Wall[];
    spikes: Wall[];
    /** Ink for the lines, px of line. */
    ink: number;
}

export const PAGE = { width: 360, height: 460 };

/** The shelf under the ball. */
const shelf = (x: number, y: number, w = 56): Wall => ({ x, y: y + 12, w, h: 8 });

export const LEVELS: DrawLevel[] = [
    { name: 'Улей', ball: { x: 50, y: 60 }, push: 1, cup: { x: 290, y: 420 }, walls: [shelf(50, 60)], spikes: [], ink: 220 },
    { name: 'Отсреща', ball: { x: 310, y: 80 }, push: -1, cup: { x: 70, y: 420 }, walls: [shelf(310, 80)], spikes: [], ink: 200 },
    { name: 'Стена', ball: { x: 50, y: 60 }, push: 1, cup: { x: 300, y: 420 }, walls: [shelf(50, 60), { x: 180, y: 330, w: 14, h: 220 }], spikes: [], ink: 200 },
    { name: 'Шипове', ball: { x: 50, y: 160 }, push: 1, cup: { x: 310, y: 300 }, walls: [shelf(50, 160), { x: 310, y: 318, w: 90, h: 24 }], spikes: [{ x: 160, y: 440, w: 300, h: 20 }], ink: 400 },
    { name: 'Нагоре', ball: { x: 50, y: 60 }, push: 1, cup: { x: 300, y: 250 }, walls: [shelf(50, 60), { x: 300, y: 268, w: 80, h: 24 }], spikes: [{ x: 180, y: 445, w: 360, h: 18 }], ink: 280 },
    { name: 'Проход', ball: { x: 60, y: 60 }, push: 1, cup: { x: 80, y: 420 }, walls: [shelf(60, 60), { x: 110, y: 200, w: 220, h: 12 }, { x: 240, y: 320, w: 180, h: 12 }], spikes: [], ink: 320 },
    { name: 'Зигзаг', ball: { x: 300, y: 50 }, push: -1, cup: { x: 290, y: 420 }, walls: [shelf(300, 50), { x: 160, y: 170, w: 240, h: 12, angle: -0.12 }, { x: 200, y: 300, w: 240, h: 12, angle: 0.12 }], spikes: [{ x: 60, y: 440, w: 120, h: 20 }], ink: 260 },
    { name: 'Скок', ball: { x: 40, y: 120 }, push: 1, cup: { x: 315, y: 330 }, walls: [shelf(40, 120), { x: 315, y: 348, w: 70, h: 24 }, { x: 60, y: 400, w: 120, h: 120 }], spikes: [{ x: 210, y: 445, w: 180, h: 18 }], ink: 300 },
];
