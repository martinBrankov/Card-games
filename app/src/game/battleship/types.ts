import type { Placement, Shots, ShotResult } from './rules';

export interface BattleshipRules {
    /** Georgi waits at least this long before he fires (ms). */
    botDelay: number;
    /** The animated board acknowledges the incoming shell instead of advancing on a timer. */
    waitForImpact?: boolean;
}

export interface BattleshipContext {
    rules: BattleshipRules;
    /** Gives numbers in [0, 1); injected so the logic can be tested. */
    random: () => number;
    /** The player's ships by FLEET slot while placing (null = not placed yet). */
    placements: (Placement | null)[];
    /** The slot the next tap places. */
    selected: number;
    /** Orientation of the next ship placed by a tap (a placed ship keeps its own). */
    horizontal: boolean;
    /** Georgi's fleet (hidden from the player's view until sunk). */
    botShips: Placement[];
    /** The player's shots at Georgi's board, and Georgi's shots at the player's. */
    shotsAtBot: Shots;
    shotsAtPlayer: Shots;
    /** The cell the golden aim is on (only the FIRE event shoots). */
    target: number | null;
    /** Destination only. Never expose a bot ship as the source of a shell. */
    incoming: number | null;
    winner: 'player' | 'bot' | null;
}

export type BattleshipEvent =
    | { type: 'SELECT_SHIP'; slot: number }
    | { type: 'ROTATE' }
    | { type: 'PLACE'; cell: number }
    | { type: 'MOVE_SHIP'; slot: number; row: number; col: number }
    | { type: 'ROTATE_SHIP'; slot: number }
    | { type: 'RANDOMIZE' }
    | { type: 'START' }
    | { type: 'TARGET'; cell: number }
    | { type: 'FIRE' }
    | { type: 'BOT_IMPACT' }
    | { type: 'NEW_GAME' };

export type BattleshipEmitted =
    | { type: 'placed'; ok: boolean }
    | { type: 'shot'; by: 'player' | 'bot'; cell: number; result: ShotResult }
    | { type: 'gameOver'; winner: 'player' | 'bot' };

/** State tags the game uses to pick what to show. */
export type BattleshipPhase = 'placing' | 'playerTurn' | 'botTurn' | 'over';
