/** The six puzzles of „Верижна машина“ (pure data): where the ball comes out, the basket, the fixed walls, and the parts in the box. */
import type { Vec } from '../physics/vec';

export type PartKind = 'plank' | 'spring' | 'fan';

export interface Wall {
    x: number;
    y: number;
    w: number;
    h: number;
    angle?: number;
}

export interface MachineLevel {
    name: string;
    /** The pipe's mouth (the ball drops out of it) and the ball's sideways speed then. */
    pipe: Vec;
    push: number;
    /** The basket: the middle of its floor. */
    basket: Vec;
    walls: Wall[];
    /** The parts in the box. */
    parts: Partial<Record<PartKind, number>>;
    /** The fewest parts it can be done with (three stars). */
    par: number;
}

/** The workshop (the field) and the box with the parts at its bottom. */
export const SHOP = { width: 360, height: 460, tray: 392 };

export const LEVELS: MachineLevel[] = [
    { name: 'Дъска', pipe: { x: 80, y: 40 }, push: 0, basket: { x: 210, y: 380 }, walls: [], parts: { plank: 1 }, par: 1 },
    { name: 'Пружина', pipe: { x: 60, y: 40 }, push: 30, basket: { x: 300, y: 200 }, walls: [{ x: 300, y: 214, w: 90, h: 12 }], parts: { spring: 1, plank: 1 }, par: 2 },
    { name: 'Вятър', pipe: { x: 60, y: 40 }, push: 0, basket: { x: 300, y: 380 }, walls: [{ x: 180, y: 300, w: 14, h: 180 }], parts: { fan: 1, plank: 1 }, par: 1 },
    { name: 'Стъпала', pipe: { x: 300, y: 40 }, push: 0, basket: { x: 70, y: 380 }, walls: [{ x: 230, y: 160, w: 120, h: 10, angle: 0.25 }, { x: 290, y: 280, w: 120, h: 10 }], parts: { plank: 2 }, par: 2 },
    { name: 'Нагоре', pipe: { x: 60, y: 40 }, push: 20, basket: { x: 290, y: 140 }, walls: [{ x: 290, y: 154, w: 90, h: 12 }, { x: 200, y: 250, w: 12, h: 120 }], parts: { spring: 1, fan: 1, plank: 1 }, par: 2 },
    { name: 'Дълъг път', pipe: { x: 40, y: 40 }, push: 40, basket: { x: 320, y: 380 }, walls: [{ x: 120, y: 200, w: 160, h: 10, angle: -0.2 }, { x: 250, y: 300, w: 12, h: 160 }], parts: { plank: 2, spring: 1, fan: 1 }, par: 2 },
];
