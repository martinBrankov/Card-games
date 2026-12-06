export type DotsResult = 'won' | 'lost' | 'draw';

export interface DotsContext {
    level: string;
    lines: number[];
    boxes: number[];
    turn: 1 | 2;
    last: number | null;
    result: DotsResult | null;
    botDelay: number;
    random: () => number;
}

export type DotsEvent = { type: 'DRAW'; line: number } | { type: 'NEW_GAME'; level: string };

export type DotsEmitted =
    | { type: 'started'; level: string }
    | { type: 'drawn'; line: number; player: 1 | 2; closed: number }
    | { type: 'over'; result: DotsResult; you: number; bot: number };

export type DotsPhase = 'playerTurn' | 'botTurn' | 'over';
