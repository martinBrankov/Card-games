import type { DeepPartial, TextPlateConfig } from '../../components';

/**
 * The one place of a card table for what the players are told (Martin, 2027-01-01): under the title, over the portraits.
 * The state of the game and what to do now stand together in it, in gold; it is as tall as its lines. Give the plate
 * `.asHint(false)`: it is as wide as its text and does not fade away.
 */
export const messagePlate = (color: number): DeepPartial<TextPlateConfig> => ({
    width: 376, height: 24, fontScale: 0.62, color, multiline: true, fitHeight: true, padding: 10,
    texts: { text: '' }, assets: { background: null, icon: null },
});

/** The lines of a message, without the empty ones. */
export const message = (...lines: (string | null | undefined)[]): string => lines.filter(Boolean).join('\n');
