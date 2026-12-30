/**
 * The colours (pictures, names …) of the seats as one player at a table of the server sees them: `list` is in the order
 * of the game against the computer, seat 0 = the player, and `side` says which of them this player has (`Game.takeSide`).
 */
export const fromSide = <T>(list: readonly T[], side: number): T[] => list.map((_, i) => list[(i + side) % list.length]);
