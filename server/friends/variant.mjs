/** The kind of a game with more than one (only tabla has them); anything else is the usual one. */
export const variantOf = (game, value) => (game === 'tabla' && ['dilbara', 'tapa'].includes(value) ? value : 'classic');
