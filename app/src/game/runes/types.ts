/** The four colours of „Руни“; on the cards they also carry a code I – IV. */
export type RuneColor = 'amber' | 'teal' | 'iris' | 'rose';
/** Normal symbols (two copies per colour) and the two special cards (one per colour). */
export type RuneSymbol = 'sun' | 'moon' | 'star' | 'wave' | 'seal' | 'echo';
/** Seats in the order of play (clockwise): 0 = you, 1 – 3 the bots left to right. */
export type RuneSeat = 0 | 1 | 2 | 3;

/** One card. `id` is unique in the deck („amber-sun-1“), `face` names its picture („amber-sun“). */
export interface RuneCard {
    id: string;
    color: RuneColor;
    symbol: RuneSymbol;
}

/** What is going on at the table (machine tags). */
export type RunesPhase = 'humanTurn' | 'humanEcho' | 'botTurn' | 'roundOver';

export interface RunesContext {
    /** 0 ≤ random() < 1: every shuffle (deal and reshuffles) uses it, so a seed repeats a round. */
    random: () => number;
    /** Deck order for a deal (tests stack it); null = shuffle the 40 cards with `random`. */
    stacked: (() => RuneCard[]) | null;
    /** Seats nobody has (a private table with fewer players). */
    empty: boolean[];
    /** One hand per seat. */
    hands: RuneCard[][];
    /** Draw pile; index 0 is the top. */
    drawPile: RuneCard[];
    /** Played cards; the last one is the top. */
    discard: RuneCard[];
    /** Whose move it is. */
    turn: RuneSeat;
    /** „Печат“: the colour the player to move must follow (only for this one move). */
    seal: RuneColor | null;
    /** „Ехо“: the current player may add one normal card of this colour, or end the turn. */
    echo: RuneColor | null;
    /** Turns in a row without a card played or drawn; one of everybody = the round ends in a tie. */
    passes: number;
    winner: RuneSeat | null;
    tie: boolean;
    /** Counts the rounds (a new round = a new number). */
    round: number;
    /** Timing (ms). */
    botDelay: number;
}

/** What a player can do. `seat` = who asks; the logic refuses anyone but the player to move. */
export type RunesEvent =
    | { type: 'PLAY'; seat: RuneSeat; id: string }
    | { type: 'DRAW'; seat: RuneSeat }
    | { type: 'END_TURN'; seat: RuneSeat }
    | { type: 'NEW_ROUND' };

/** What the logic announces so the view can show it. */
export type RunesEmitted =
    | { type: 'dealt'; hands: RuneCard[][]; top: RuneCard; drawCount: number; round: number }
    | { type: 'played'; seat: RuneSeat; card: RuneCard; bonus: boolean }
    | { type: 'drew'; seat: RuneSeat; card: RuneCard }
    | { type: 'skipped'; seat: RuneSeat }
    | { type: 'reshuffled'; count: number }
    | { type: 'echoEnded'; seat: RuneSeat }
    | { type: 'roundOver'; winner: RuneSeat | null };

export interface RunesInput {
    random?: () => number;
    stacked?: () => RuneCard[];
    /** Seats nobody has. */
    empty?: boolean[];
    botDelay?: number;
}
