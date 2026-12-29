import type { CardData } from '../../../components';
import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import { SEATS, type Call } from '../rules';
import { TABLE_PACE, Table, botName, type BelotResult, type TableHost, type TablePace, type TableView } from './Table';

export { TABLE_PACE, type BelotResult, type Said, type TablePace, type TableView } from './Table';

/** Who sits down: the gateway's identity of a player, or the platform's own seat (`operator: ''`; `botName`: a plain bot). */
export interface BelotIdentity {
    operator: string;
    player: string;
    botName?: string;
    /** The name and the rating the others see. */
    name?: string;
    rating?: number;
    /** The player's id on the site, for a request for friendship; none for players of other operators. */
    contact?: string;
}

/**
 * One instance per operator pool: the players who wait and the tables. Only the authenticated gateway supplies
 * identities. `belot:join` waits for four people (`belot:waiting` → how many there are) or goes back to the player's
 * table; plain bots take seats only beside those who agreed (`belot:botOffer` → `belot:bot`, or `belot:wait` to keep
 * waiting); `belot:leave` leaves the table and waits for a new one. The match itself is `Table`.
 */
export class BelotServer implements LocalServer, TableHost {
    private readonly peers = new Map<string, ServerPeer>();
    private readonly waiting = new Set<string>();
    /** Who of the waiting was asked about bots, and who agreed. */
    private readonly offered = new Set<string>();
    private readonly agreed = new Set<string>();
    /** The table of every player who sits at one. */
    private readonly tables = new Map<string, Table>();
    private readonly names = new Map<string, string>();
    private readonly contacts = new Map<string, string>();
    /** The players' ratings (`identity.rating`, then `setRating`), by seat id. */
    private readonly ratings = new Map<string, number>();
    /** Told once when a match ends (the platform rates it). */
    onResult?: (result: BelotResult) => void;
    /** When somebody last said „keep waiting“: the bots' delay counts from here. */
    waitingSince = 0;

    constructor(private readonly options: { privateBots?: number; random?: () => number; pace?: Partial<TablePace> } = {}) {}

    // ---------------------------------------------------------------- for the matchmaker

    get waitingIds(): string[] {
        return [...this.waiting];
    }

    get roomCount(): number {
        return new Set(this.tables.values()).size;
    }

    /** Somebody agreed to play with bots, and how many they need. */
    get botWanted(): boolean {
        return this.agreed.size > 0;
    }
    get botSeats(): number {
        return SEATS.length - this.agreed.size;
    }

    /** Asks the waiting players whether bots may take the free seats; true if a question went out now. */
    offerBot(): boolean {
        const ask = [...this.waiting].filter((id) => !botName(id) && !this.offered.has(id));
        for (const id of ask) {
            this.offered.add(id);
            this.push(id, 'belot:botOffer');
        }
        return ask.length > 0;
    }

    /** A player's rating, if known (the matchmaker seats opponents near it). */
    ratingOf(id: string): number | undefined {
        return this.ratings.get(id);
    }

    /** A player's new rating after a match. */
    setRating(id: string, rating: number): void {
        if (this.peers.has(id)) this.ratings.set(id, rating);
    }

    // ---------------------------------------------------------------- connections

    connect(peer: ServerPeer, identity?: BelotIdentity): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player, identity.botName]);
        if (identity.name) this.names.set(id, identity.name);
        if (identity.contact) this.contacts.set(id, identity.contact);
        if (Number.isFinite(identity.rating)) this.ratings.set(id, identity.rating as number);
        return {
            receive: (frame) => {
                const error = this.handle(id, peer, frame);
                if (frame.id) peer.send({ type: frame.type, replyTo: frame.id, error, ts: Date.now() });
            },
            close: () => {
                if (this.peers.get(id) !== peer) return;
                this.peers.delete(id);
                this.stopWaiting(id);
                this.tables.get(id)?.disconnected();
                this.forget(id);
                this.updateWaiting();
            },
        };
    }

    private handle(id: string, peer: ServerPeer, frame: WireMessage): string | undefined {
        if (frame.type === 'belot:join') return this.join(id, peer);
        if (this.peers.get(id) !== peer) return 'join';
        if (frame.type === 'belot:leave') {
            const table = this.tables.get(id);
            this.tables.delete(id);
            table?.leave(id);
            return this.join(id, peer);
        }
        if (this.waiting.has(id) && (frame.type === 'belot:bot' || frame.type === 'belot:wait')) return this.answer(id, frame.type === 'belot:bot');
        const table = this.tables.get(id);
        if (!table) return 'join';
        return table.command(id, frame.type, frame.payload as { revision: number; call: Call; card: CardData });
    }

    /** The answer to `belot:botOffer`: bots at once, or on with the search. */
    private answer(id: string, bots: boolean): undefined {
        if (bots && this.offered.has(id)) this.agreed.add(id);
        if (bots) return;
        this.offered.delete(id);
        this.agreed.delete(id);
        this.waitingSince = Date.now();
    }

    /** What is kept of a player who neither sits here nor is connected. */
    private forget(id: string): void {
        if (this.peers.has(id) || this.tables.has(id)) return;
        this.names.delete(id);
        this.contacts.delete(id);
        this.ratings.delete(id);
    }

    // ---------------------------------------------------------------- waiting for four

    private join(id: string, peer: ServerPeer): undefined {
        this.peers.set(id, peer);
        const table = this.tables.get(id);
        if (table) return void table.sit(id);
        this.waiting.add(id);
        if (this.options.privateBots) this.agreed.add(id);
        const people = this.waitingIds.filter((other) => !botName(other));
        const withBots = this.waitingIds.filter((other) => this.agreed.has(other) || botName(other));
        const four = [people, withBots].find((group) => group.length >= SEATS.length);
        if (four) this.seat(four.slice(0, SEATS.length));
        this.updateWaiting();
    }

    private seat(players: string[]): void {
        const table = new Table(players, this, { ...TABLE_PACE, ...this.options.pace }, this.options.random);
        for (const id of players) {
            this.stopWaiting(id);
            this.tables.set(id, table);
        }
        table.start();
    }

    private stopWaiting(id: string): void {
        for (const list of [this.waiting, this.offered, this.agreed]) list.delete(id);
    }

    private updateWaiting(): void {
        // The bots of a private table have their seats already.
        const count = Math.min(SEATS.length, this.waiting.size + (this.options.privateBots ?? 0));
        for (const id of this.waiting) this.push(id, 'belot:waiting', { count });
    }

    private push(id: string, type: string, payload?: unknown): void {
        this.peers.get(id)?.send({ type, payload, ts: Date.now() });
    }

    // ---------------------------------------------------------------- for the tables

    connected(id: string): boolean {
        return this.peers.has(id) && this.tables.has(id);
    }

    name(id: string): string | undefined {
        return this.names.get(id);
    }

    contact(id: string): string | undefined {
        return this.contacts.get(id);
    }

    rating(id: string): number | undefined {
        return this.ratings.get(id);
    }

    send(id: string, view: TableView): void {
        this.push(id, 'belot:view', view);
    }

    over(table: Table, result: BelotResult | null, brokenOff: boolean): void {
        for (const id of table.players) {
            if (this.tables.get(id) !== table) continue;
            this.tables.delete(id);
            if (brokenOff) this.push(id, 'belot:expired');
            this.forget(id);
        }
        if (result) this.onResult?.(result);
    }

    dispose(): void {
        for (const table of new Set(this.tables.values())) table.dispose();
        for (const list of [this.tables, this.peers, this.waiting, this.offered, this.agreed]) list.clear();
    }
}
