import type { Position, Side, Step } from './rules';

export interface TablaRules {
    variant?: import('./rules').Variant;
    /** Points to win the match. */
    target: number;
    /** May the doubling cube be used („УДВОИ“). */
    doubling: boolean;
    botDelay: number;
    /** Pause between the bot's checkers / after the dice land (ms). */
    stepDelay: number;
}

/** A finished game: who won, how (1 normal, 2 „марс“, 3 double „марс“) and the points (× the cube). */
export interface GameResult {
    winner: Side;
    kind: 1 | 2 | 3;
    points: number;
    /** Won because the other side refused a double. */
    dropped: boolean;
}

export interface TablaContext {
    rules: TablaRules;
    random: () => number;
    position: Position;
    /** The position when the turn began (undo goes back here). */
    turnStart: Position;
    turn: Side;
    /** The roll being played (null before rolling). */
    dice: [number, number] | null;
    /** Checkers moved so far this turn. */
    done: Step[];
    /** The bot's play, moved one checker at a time. */
    botPlan: Step[];
    cube: { value: number; owner: Side | null };
    score: Record<Side, number>;
    games: number;
    rolls: number;
    result: GameResult | null;
}

/** What the player can do. */
export type TablaEvent =
    | { type: 'ROLL' }
    | { type: 'DOUBLE' }
    | { type: 'TAKE' }
    | { type: 'DROP' }
    | { type: 'STEP'; from: number | 'bar'; to: number | 'off' }
    | { type: 'UNDO' }
    | { type: 'COMMIT' }
    | { type: 'NEXT_GAME' }
    | { type: 'NEW_MATCH' };

/** What the logic announces, so the game can show it. */
export type TablaEmitted =
    | { type: 'started'; position: Position; score: Record<Side, number> }
    | { type: 'opening'; dice: Record<Side, number>; starts: Side | null }
    | { type: 'rolled'; side: Side; dice: [number, number] }
    | { type: 'moved'; side: Side; step: Step; position: Position }
    | { type: 'undone'; position: Position }
    | { type: 'noMove'; side: Side }
    | { type: 'doubled'; by: Side; value: number }
    | { type: 'taken'; by: Side; value: number }
    | { type: 'gameOver'; result: GameResult; score: Record<Side, number> }
    | { type: 'matchOver'; winner: Side; score: Record<Side, number> };

/** State tags the game uses to pick what to show. */
export type TablaPhase = 'opening' | 'playerRoll' | 'playerMove' | 'playerAnswer' | 'botTurn' | 'gameOver' | 'matchOver';
