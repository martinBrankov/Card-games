import { createHash } from 'node:crypto';

/** How an instance names whoever sits at an unfinished game (nobody reads names from a beat). */
export const seatHash = (operator, player, game) => createHash('sha256').update(JSON.stringify([operator, player, game])).digest('base64url').slice(0, 14);
