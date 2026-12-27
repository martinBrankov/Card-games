import { PlayingCard } from '../../elements';

/** Where one card of a trick lies, relative to the trick's centre. */
export interface TrickSlot {
    x: number;
    y: number;
    rotation?: number;
}

/**
 * Belot's table (`core/belotEmerald/table.css`, `.from0` … `.from3`): the cards of a trick overlap round the centre,
 * each turned a little towards its player, so they can be as big as the cards in the hand (Martin: „картите се
 * застъпват една друга и така има възможност да са по-големи … същата стратегия и за другите игри с карти“).
 * Per number of players: [x as a share of the card's width, y as a share of its height, turn in degrees].
 */
const OVERLAP: Record<number, Record<string, [number, number, number]>> = {
    4: { south: [0, 0.33, -4], east: [0.77, 0.06, 13], north: [0, -0.29, 3], west: [-0.77, 0.06, -13] },
    3: { south: [0, 0.27, -3], east: [0.62, -0.1, 11], west: [-0.62, -0.1, -11] },
    2: { north: [-0.22, -0.1, -6], south: [0.22, 0.12, 6] },
};

/** Slots for `seats` (south / east / north / west, or two / three of them) overlapping like Belot's, for this card size. */
export function overlappingSlots(cardWidth: number, seats: readonly string[], verticalSpread = 1): Record<string, TrickSlot> {
    const layout = OVERLAP[seats.length] ?? OVERLAP[4];
    const height = cardWidth * PlayingCard.RATIO;
    return Object.fromEntries(seats.map((seat) => {
        const [x, y, turn] = layout[seat] ?? [0, 0, 0];
        return [seat, { x: x * Math.min(cardWidth, 72), y: y * height * verticalSpread, rotation: (turn * Math.PI) / 180 }];
    }));
}

