/** „Полет“ on the wire: what the game asks the server and the room view the server pushes. */

export type FlightPhaseName = 'betting' | 'flying' | 'crashed';

/** One player of the room as everybody sees them this round. */
export interface FlightSeat {
    id: string;
    /** One row per aircraft. Slot zero keeps the original player id. */
    owner: string;
    slot: number;
    crashedAt: number | null;
    name: string;
    bot: boolean;
    /** The bet of this round (null = sits out). */
    bet: number | null;
    /** The auto cash-out (0 = none). */
    auto: number;
    /** Cashed out at (null = still flying / lost). */
    cashedAt: number | null;
}

/** The room after every change (`flight:view`). Times are relative to when it was sent. */
export interface FlightView {
    room: string;
    round: number;
    phase: FlightPhaseName;
    /** A solo round only starts its countdown after the first accepted bet. */
    waitingForBet?: boolean;
    /** Betting: ms left; flying: ms since take-off; crashed: ms left of the pause. */
    ms: number;
    /** Where the flight ended (only once it has). */
    crash: number | null;
    seats: FlightSeat[];
    /** The last flights' end points, newest first. */
    history: number[];
}

/** `flight:join {name, solo}` → */
export interface FlightJoined {
    you: string;
    maxPlanes: number;
    room: string;
}

/** `flight:bet {amount, auto, slot, round}` → {ok}; `flight:cancel {slot, round}` → {slot, round}; `flight:cashout {slot, round}` → {multiplier}. Errors: phase, bet, none, late. */
export type FlightError = 'phase' | 'bet' | 'none' | 'late' | 'join';
