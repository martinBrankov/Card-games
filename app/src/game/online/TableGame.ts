/**
 * A game played at a table on the server (`TableServer`): people take the seats, bots fill the rest.
 *
 * Seats are numbered 0 … seats-1 in the order they play. What a player gets from the server is always turned so
 * that they are seat 0 – the game on their screen is the same one that is played against the computer.
 */
export interface TableGame {
    readonly id: string;
    /** How many play at a table (people and bots together). */
    readonly seats: number;
    /** The names the game's own texts use for the opponents, by relative seat 1 … seats-1 („Георги“, „Мария“ …). */
    readonly names: readonly (string | readonly string[])[];
    /** A new table; `start()` is called once everybody has a seat. */
    create(host: TableHost): TableCore;
}

/** What a table gets from the server that runs it. */
export interface TableHost {
    readonly variant?: string;
    readonly random: () => number;
    /** Multiplies every pause (the tests play quickly). */
    readonly pace: number;
    /** So many turns in a row not played: the seat goes to a bot. */
    readonly patience: number;
    /** A person has this seat (also while they reconnect); otherwise the game's own bot plays it. */
    isHuman(seat: number): boolean;
    /** The person of this seat is connected right now. */
    isPresent(seat: number): boolean;
    /** To the person of a seat; every message is kept until they surely have it (see `TableServer`). */
    send(seat: number, type: string, payload: unknown): void;
    /** The same without keeping it: pictures of a moving game, where only the newest one counts. */
    stream(seat: number, type: string, payload: unknown): void;
    /** The person did not play or left: a bot takes over the seat. */
    dismiss(seat: number, reason: 'idle' | 'over'): void;
    /** How many people sat down when the table was made. */
    readonly people: number;
}

/** The game at one table. */
export interface TableCore {
    start(): void;
    message(seat: number, type: string, payload: unknown): void;
    /** The person of this seat is gone; `host.isHuman(seat)` is already false. */
    seatLeft(seat: number): void;
    dispose(): void;
}

/** One change of the game, as one player sees it (`table:view`). */
export interface TableView {
    /** The state of the game's machine (its value) and its data, from this player's side; no functions, nothing hidden. */
    state: unknown;
    context: Record<string, unknown>;
    /** What the machine announced with this change. */
    events: { type: string }[];
    /** The relative seat on turn (0 = this player), null: nobody in particular. */
    turn: number | null;
    /** The time left for the player on turn, ms. */
    clock?: number;
    /** The next change waits until the player's own game sends this event (it is not for the server). */
    until?: string;
    /** … but no longer than this, ms (default 6000): a shot may take a while. */
    hold?: number;
    /** Shown at once even while a change before it is still waited for (the sweeping beside a sliding stone). */
    pass?: boolean;
    /** This player is ready and waits for the others. */
    waiting?: boolean;
}

/** The first message of a table (`table:start`). */
export interface TableStart {
    /** The players by relative seat (0 = this player); `contact`: the id on the site of one who can be asked for friendship. */
    players: { name: string; bot: boolean; contact?: string }[];
    /** [the name in the game's texts, the player's name]. */
    names: [string, string][];
}
