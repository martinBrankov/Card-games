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
    /** The fewest who can play it at a private table: the other seats stay empty (default: all are taken). */
    readonly minSeats?: number;
    /** The names the game's own texts use for the opponents, by relative seat 1 … seats-1 („Георги“, „Мария“ …). */
    readonly names: readonly (string | readonly string[])[];
    /** Partners sit opposite each other: seats 0 and 2 against 1 and 3. */
    readonly teams?: boolean;
    /** A new table; `start()` is called once everybody has a seat. */
    create(host: TableHost): TableCore;
}

/** What a table gets from the server that runs it. */
export interface TableHost {
    readonly variant?: string;
    readonly random: () => number;
    /** Multiplies every pause (the tests play quickly). */
    readonly pace: number;
    /** Time for a move, ms (before `pace`): whoever lets it run out loses. */
    readonly turnMs: number;
    /** Seats nobody has in this game, not even a bot: a private table with fewer players. */
    readonly empty?: readonly number[];
    /** A person has this seat (also while they reconnect); otherwise the game's own bot plays it. */
    isHuman(seat: number): boolean;
    /** The person of this seat is connected right now. */
    isPresent(seat: number): boolean;
    /** To the person of a seat; every message is kept until they surely have it (see `TableServer`). */
    send(seat: number, type: string, payload: unknown): void;
    /** The same without keeping it: pictures of a moving game, where only the newest one counts. */
    stream(seat: number, type: string, payload: unknown): void;
    /** The game is over and nobody started another one: the person goes. */
    dismiss(seat: number): void;
    /**
     * The person's time ran out: they lose and leave the table, unless the others give them more. The core may be paused
     * (until `resume` or `seatLeft`) or disposed after this.
     */
    forfeit(seat: number): void;
    /** The game ended; `winners`: their seats (none: a draw), null: unknown. */
    finish(winners: number[] | null): void;
    /** The same people started another game. */
    begin(): void;
    /** The seats whose side somebody watches (`watching.ts`): `watchView` goes to them with every change. */
    watched(): readonly number[];
    /** To those who watch from the side of this seat. */
    showWatchers(seat: number, type: string, payload: unknown): void;
    /** How many people sat down when the table was made. */
    readonly people: number;
}

/** The game at one table. */
export interface TableCore {
    /** The game has ended: whoever leaves now loses nothing. */
    readonly over: boolean;
    start(): void;
    message(seat: number, type: string, payload: unknown): void;
    /** Nothing moves until `seatLeft` or `resume`: the people decide whether the game goes on. */
    pause(): void;
    /** On with the same people; whoever is on turn has the whole time of a move again. */
    resume(): void;
    /** The person of this seat is gone; `host.isHuman(seat)` is already false. The game goes on with a bot. */
    seatLeft(seat: number): void;
    /** The whole game as it is now, for a page that opens anew. */
    show(seat: number): void;
    /** The whole game as it is now for somebody who watches from the side of this seat: only what everybody may see. */
    watchView(seat: number): TableView;
    /** The time left for this seat's move, ms; null: it is not their turn. */
    clock(seat: number): number | null;
    /** The time left of the turn that runs now, whoever plays, ms; null: none does. */
    turnLeft(): number | null;
    /** The seat plays no more (without chips) and only watches. */
    out?(seat: number): boolean;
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
    /**
     * Which side of the game this player has (0 = the one „the player“ has against the computer: white, red …): every
     * player sees themselves as seat 0, so this alone says whose colour is whose. Relative seat s has side `side + s`.
     */
    side?: number;
    /** The time left for the player on turn, ms; without a turn: for everybody at once. */
    clock?: number;
    /** A game without turns: `clock` is what this player, who does not touch the screen, has left before losing. */
    idle?: boolean;
    /** The next change waits until the player's own game sends this event (it is not for the server). */
    until?: string;
    /** … but no longer than this, ms (default 6000): a shot may take a while. */
    hold?: number;
    /** Shown at once even while a change before it is still waited for (the sweeping beside a sliding stone). */
    pass?: boolean;
    /** The game as it is, for a page that opened anew: nothing before it was shown. */
    whole?: boolean;
    /** This player is ready and waits for the others. */
    waiting?: boolean;
}

/** The first message of a table (`table:start`). */
export interface TableStart {
    /** The players by relative seat (0 = this player); `contact`: the id on the site of one who can be asked for friendship; `empty`: nobody sits there. */
    players: { name: string; bot: boolean; contact?: string; empty?: boolean }[];
    /** [the name in the game's texts, the player's name]. */
    names: [string, string][];
}
