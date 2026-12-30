import type { Observable } from 'rxjs';
import type { TableView } from '../online/TableGame';

/**
 * A table of the server this player sits at (core implements it: `core/game/OnlineTable`). The game shows what the
 * server sends (`views$`) and sends what the player does; it is always „the player“ of the game, seat 0.
 */
export interface GameTable {
    /** [a name in the game's texts, the player's name in its place]. */
    readonly names: readonly (readonly [string, string])[];
    /** Somebody only watches this table: the name of the player from whose side they see it (seat 0). */
    readonly watching?: string;
    /** Every change of the game. The ones that came before the subscription are kept for it. */
    readonly views$: Observable<TableView>;
    /** What the player did (an event of the game's machine). `every`: one of its kind in so many ms, the newest (a moving finger). */
    send(event: { type: string }, every?: number): void;
    /** The player asks for a new game: with the same people when this one is over, else they leave the table. */
    restart(): void;
    /** Other messages of games with rules of their own (`TableCore.message`). */
    readonly messages$: Observable<{ type: string; payload: unknown }>;
    tell(type: string, payload: unknown): void;
}
