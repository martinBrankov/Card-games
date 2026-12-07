/** „Аерохокей“: the score to win and whose goal it was. Pure. */

export type Side = 'player' | 'bot';

/** First to this many goals wins. */
export const GOALS_TO_WIN = 7;

export const otherSide = (s: Side): Side => (s === 'player' ? 'bot' : 'player');
