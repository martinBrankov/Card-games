// Ratings of every player – people and personas alike – per game: Elo, the way chess sites count it. A new player
// starts at START and moves fast (K 40 for the first 30 games), then K 20 (10 from 2100). Teams (Belot) are rated by
// the average of each side; every player of a side gets the side's change with their own K.

export const START = 1200;

/** The chance that a player of rating `a` beats one of rating `b`. */
export const expected = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));

/** How fast a rating moves: by games played and rating. */
export const kFactor = ({ rating, games }) => (games < 30 ? 40 : rating < 2100 ? 20 : 10);

/**
 * New ratings after a game of two sides. `sides`: two arrays of `{ rating, games }`; `score`: the first side's result
 * (1 won, 0.5 draw, 0 lost). Returns the changes, in the same shape.
 */
export function rate(sides, score) {
    const average = (side) => side.reduce((sum, p) => sum + p.rating, 0) / side.length;
    const [a, b] = sides.map(average);
    const results = [score, 1 - score];
    const odds = [expected(a, b), expected(b, a)];
    return sides.map((side, i) => side.map((p) => Math.round(kFactor(p) * (results[i] - odds[i]))));
}
