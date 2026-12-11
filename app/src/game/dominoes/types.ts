import type { End, Placed, Side, Tile } from './rules';

export interface DominoesRound {
    /** null = a blocked round with equal points. */
    winner: Side | null;
    points: number;
    reason: 'domino' | 'blocked';
}

export interface DominoesContext {
    level: string;
    hands: Record<Side, Tile[]>;
    boneyard: Tile[];
    line: Placed[];
    turn: Side;
    /** Passes in a row (two = the line is blocked). */
    passes: number;
    scores: Record<Side, number>;
    round: number;
    /** The tile played last (its id). */
    last: string | null;
    roundResult: DominoesRound | null;
    matchWinner: Side | null;
    /** Numbers the player could not match lately (he drew or passed on them) – Георги remembers. */
    playerLacks: number[];
    botDelay: number;
    random: () => number;
}

export type DominoesEvent =
    | { type: 'PLAY'; id: string; end: End }
    | { type: 'DRAW' }
    | { type: 'PASS' }
    | { type: 'NEXT' }
    | { type: 'NEW_GAME'; level: string };

export type DominoesEmitted =
    | { type: 'started'; round: number; starter: Side }
    | { type: 'played'; side: Side; id: string; end: End }
    | { type: 'drew'; side: Side; boneyard: number }
    | { type: 'passed'; side: Side }
    | { type: 'roundOver'; result: DominoesRound; scores: Record<Side, number>; botHand: Tile[] }
    | { type: 'matchOver'; winner: Side; scores: Record<Side, number> }
    | { type: 'denied' };

export type DominoesPhase = 'playerTurn' | 'botTurn' | 'roundOver' | 'over';
