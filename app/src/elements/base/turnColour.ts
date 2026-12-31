/** The colour of the time left for a move: green at first, then through yellow, bright red for the last third. */
export function turnHue(left: number, total: number): number {
    return Math.round(130 * Math.min(1, Math.max(0, (left / Math.max(1, total) - 1 / 3) / 0.5)));
}

export const turnColour = (left: number, total: number): string => `hsl(${turnHue(left, total)}, 100%, 50%)`;
