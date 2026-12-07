export interface MiniGolfContext {
    /** Index of the hole being played. */
    hole: number;
    /** Strokes of the finished holes. */
    cards: number[];
    /** Strokes on this hole so far. */
    strokes: number;
    best: number | null;
}

export type MiniGolfEvent = { type: 'SHOT' } | { type: 'STOPPED' } | { type: 'SUNK' } | { type: 'WATER' } | { type: 'NEXT' } | { type: 'NEW_GAME' };

export type MiniGolfEmitted =
    | { type: 'started' }
    | { type: 'hole'; hole: number }
    | { type: 'shot'; strokes: number }
    | { type: 'water'; strokes: number }
    | { type: 'holeDone'; hole: number; strokes: number; par: number; sunk: boolean }
    | { type: 'over'; total: number; par: number; best: number; record: boolean };

export type MiniGolfPhase = 'aiming' | 'rolling' | 'holeDone' | 'over';
