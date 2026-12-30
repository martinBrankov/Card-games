/**
 * A private table may be played by fewer than the game has places for: the machine's data says which seats are `empty`
 * (nobody sits there, not even a bot), from the side of whoever looks.
 */
export const noneEmpty = (seats: number): boolean[] => Array(seats).fill(false);

/** Shows what belongs to the taken seats and hides the rest; `parts`: lists with one part per seat. */
export function showTaken(empty: readonly boolean[], ...parts: { visible: boolean }[][]): void {
    for (const list of parts) list.forEach((part, seat) => (part.visible = !empty[seat]));
}
