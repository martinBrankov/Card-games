// What Gamuko Coins are earned with and what they buy. Every price is here; the pages show what the service tells them.
// The coins are never changed back into money and never staked in a game (Martin, 2.1.2027).

/** An ad watched to its end: `coins`, at most `perDay` a day; an ad cannot be over sooner than `leastMs`. */
export const AD = { coins: 10, perDay: 10, leastMs: 5000, longestMs: 10 * 60_000 };

/** id → price and what it gives: `days` without ads, a `skin` for ever, or one `help` in a game. */
export const OFFERS = {
    'ads-1': { price: 50, days: 1 },
    'ads-7': { price: 250, days: 7 },
    'ads-30': { price: 800, days: 30 },
    'skin-glass': { price: 150, skin: 'glass' },
    'skin-classic': { price: 150, skin: 'classic' },
    hint: { price: 5, help: true },
    undo: { price: 1, help: true },
};
/** The skin everybody has. */
export const FREE_SKIN = 'emerald';
