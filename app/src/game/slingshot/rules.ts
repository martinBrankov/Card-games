/** „Прашка“: points. Pure. */
import type { Material } from './levels';

export type Broken = Material | 'jar';

export const POINTS: Record<Broken, number> = { jar: 500, glass: 50, wood: 100, stone: 0 };
/** Each stone left when the last amphora breaks. */
export const STONE_BONUS = 1000;
