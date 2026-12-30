import type { ServerPeer } from '../base/GameNetwork';

/**
 * Watching an online game. A player asks for a link (`watch:share`); whoever opens it connects to the same game server
 * as a client of its own (`watch:join` with the code) and gets the game's own messages: the table from the side of
 * the player who shared it, without anybody's hidden cards and with nothing to do. A viewer has no seat, no account and
 * cannot send anything to the game.
 *
 * To the players: `watch:shared` (`WatchState`). To a viewer: `watch:over` (`{ reason: 'ended' | 'full' }`) and what the
 * players of the game get (`table:start`, `table:view`, `table:left`; `chess:view`; `belot:view`).
 */
export interface WatchState {
    /** How many people watch; null: nobody shares the table. */
    viewers: number | null;
    /** The code of this player's own link. */
    code?: string;
}

/** At most this many people watch through one link. */
export const VIEWERS = 24;

/** One link: a table and the player from whose side it is seen. */
export interface Show<T> {
    readonly code: string;
    readonly table: T;
    /** The player who shares it (their id at the server). */
    by: string;
    seat: number;
    readonly peers: Set<ServerPeer>;
}

/** The links of one game server. */
export class Shows<T extends object> {
    private readonly shows = new Map<string, Show<T>>();

    /**
     * @param changed the players of this table hear who watches (`stateFor`)
     * @param greet the whole game as it is now, for somebody who has just come
     */
    constructor(private readonly changed: (table: T) => void, private readonly greet: (show: Show<T>, peer: ServerPeer) => void) {}

    /** The link of a player; the same one when they ask again. */
    open(table: T, by: string, seat: number): string {
        const own = this.of(table).find((show) => show.by === by);
        if (own) return own.code;
        const code = crypto.randomUUID();
        this.shows.set(code, { code, table, by, seat, peers: new Set() });
        this.changed(table);
        return code;
    }

    /** Somebody opened a link; null: there is no such link, or no more place (they are told). */
    watch(code: string, peer: ServerPeer): { close(): void } | null {
        const show = this.shows.get(code);
        if (!show) return null;
        if (show.peers.size >= VIEWERS) {
            peer.send({ type: 'watch:over', payload: { reason: 'full' }, ts: Date.now() });
            return { close: () => undefined };
        }
        show.peers.add(peer);
        this.greet(show, peer);
        this.changed(show.table);
        return {
            close: () => {
                if (show.peers.delete(peer) && this.shows.has(code)) this.changed(show.table);
            },
        };
    }

    of(table: T): Show<T>[] {
        return this.shows.size ? [...this.shows.values()].filter((show) => show.table === table) : [];
    }

    send(show: Show<T>, type: string, payload: unknown): void {
        const message = { type, payload, ts: Date.now() };
        for (const peer of show.peers) peer.send(message);
    }

    stateFor(table: T, id: string): WatchState {
        const shows = this.of(table);
        if (!shows.length) return { viewers: null };
        return { viewers: shows.reduce((sum, show) => sum + show.peers.size, 0), code: shows.find((show) => show.by === id)?.code };
    }

    /** The table is over, or only the link of `by`. */
    end(table: T, by?: string): void {
        const over = this.of(table).filter((show) => by === undefined || show.by === by);
        for (const show of over) {
            this.shows.delete(show.code);
            this.send(show, 'watch:over', { reason: 'ended' });
            show.peers.clear();
        }
        if (over.length) this.changed(table);
    }
}
