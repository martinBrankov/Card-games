import type { CardData } from '../../../components';
import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import { SEATS, type Call } from '../rules';
import { CHOICE_MS, DROP_MS, Matchmaking, type MetPlayer, type OpenTable, type Outcome, type PlayerRecord } from '../../online/meeting';
import { MoreTime } from '../../online/moreTime';
import { Shows } from '../../online/watching';
import { TABLE_PACE, Table, botName, isPerson, type BelotResult, type TableHost, type TablePace, type TableView } from './Table';

export { TABLE_PACE, type BelotResult, type Said, type TablePace, type TableView } from './Table';

/** Who sits down: the gateway's identity of a player, or the platform's own seat (`operator: ''`; `botName`: a plain bot). */
export interface BelotIdentity {
    operator: string;
    player: string;
    botName?: string;
    /** The name and the rating the others see. */
    name?: string;
    rating?: number;
    /** Their games so far; none for a guest or a plain bot. */
    record?: PlayerRecord;
    /** The player's id on the site, for a request for friendship; none for players of other operators. */
    contact?: string;
}

/** One team is gone: the people of the other have won and say whether the match goes on with bots. */
interface Choice {
    asked: Set<string>;
    name: string;
    until: number;
    timer: ReturnType<typeof setTimeout>;
}

/**
 * One instance per operator pool: the players who wait and the tables. Only the authenticated gateway supplies
 * identities. `belot:join` waits for four people (`belot:waiting` → how many there are; the four meet first,
 * `online/meeting.ts`) or goes back to the player's table; plain bots take seats only beside those who agreed (`belot:botOffer` → `belot:bot`, or `belot:wait` to keep
 * waiting); `belot:leave` leaves the table – an unfinished match is lost – and waits for a new one, `match:leave` leaves
 * for good. The match itself is `Table`.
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
    private readonly records = new Map<string, PlayerRecord>();
    private readonly choices = new Map<Table, Choice>();
    /** Lost connections that are not counted yet. */
    private readonly dropping = new Map<string, ReturnType<typeof setTimeout>>();
    private readonly matchmaking: Matchmaking;
    private readonly more: MoreTime<Table>;
    private readonly shows = new Shows<Table>(
        (table) => {
            for (const id of table.players) if (this.tables.get(id) === table) this.push(id, 'watch:shared', this.shows.stateFor(table, id));
        },
        ({ table, by }, peer) => peer.send({ type: 'belot:view', payload: table.watchView(by), ts: Date.now() })
    );
    /** Told when somebody has lost or won before the end of a match. */
    onOutcome?: (outcome: Outcome) => void;
    /** Told when somebody leaves an unfinished match or loses the connection during it. */
    onQuit?: (id: string, how: 'leave' | 'drop') => void;
    /** Told once when a match ends (the platform rates it). */
    onResult?: (result: BelotResult) => void;
    /** When somebody last said „keep waiting“: the bots' delay counts from here. */
    waitingSince = 0;

    constructor(private readonly options: { private?: boolean; privateBots?: number; random?: () => number; pace?: Partial<TablePace>; meetPace?: number } = {}) {
        this.more = new MoreTime((id, type, payload) => this.push(id, type, payload), this.wait);
        this.matchmaking = new Matchmaking(
            {
                card: (id): MetPlayer => ({ name: this.names.get(id) ?? 'Играч', record: this.records.get(id) }),
                tell: (id, type, payload) => this.push(id, type, payload),
                seat: (people) => this.seat(people),
                back: (rest, by, gone) => {
                    const waiting = [...rest, ...this.waiting, ...(gone ? [] : [by])];
                    this.waiting.clear();
                    for (const id of waiting) this.waiting.add(id);
                    this.gather();
                },
                again: () => this.gather(),
            },
            this.wait
        );
    }

    /** Multiplies the times around the match (tests). */
    private get wait(): number {
        return this.options.meetPace ?? 1;
    }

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

    setRecord(id: string, record: PlayerRecord): void {
        if (this.peers.has(id) || this.tables.has(id)) this.records.set(id, record);
    }

    /** The two do not meet for now: one of them has just looked for somebody else. */
    avoids(a: string, b: string): boolean {
        return this.matchmaking.avoids(a, b);
    }

    /** The unfinished match of a player who may be away from it. */
    openTable({ operator, player }: Pick<BelotIdentity, 'operator' | 'player'>): OpenTable | null {
        const id = JSON.stringify([operator, player, undefined]);
        const table = this.tables.get(id);
        return table && !table.over ? { left: this.choices.has(table) ? null : table.timeLeft(id), opponents: this.opponents(table, id) } : null;
    }

    // ---------------------------------------------------------------- connections

    /** Somebody with a link watches a table (`online/watching.ts`); null: no such link here. */
    watch(code: string, peer: ServerPeer): { close(): void } | null {
        return this.shows.watch(code, peer);
    }

    connect(peer: ServerPeer, identity?: BelotIdentity): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player, identity.botName]);
        if (identity.name) this.names.set(id, identity.name);
        if (identity.contact) this.contacts.set(id, identity.contact);
        if (Number.isFinite(identity.rating)) this.ratings.set(id, identity.rating as number);
        if (identity.record) this.records.set(id, identity.record);
        return {
            receive: (frame) => {
                const error = this.handle(id, peer, frame);
                if (frame.id) peer.send({ type: frame.type, replyTo: frame.id, error, ts: Date.now() });
            },
            close: () => {
                if (this.peers.get(id) !== peer) return;
                this.peers.delete(id);
                this.matchmaking.gone(id);
                this.stopWaiting(id);
                this.away(id);
                this.forget(id);
                this.updateWaiting();
            },
        };
    }

    private handle(id: string, peer: ServerPeer, frame: WireMessage): string | undefined {
        if (frame.type === 'belot:join') return this.join(id, peer);
        if (this.peers.get(id) !== peer) return 'join';
        if (frame.type === 'belot:leave') {
            this.leave(id, 'left');
            return this.join(id, peer);
        }
        const yes = (frame.payload as { yes?: unknown } | undefined)?.yes === true;
        if (frame.type === 'match:leave') {
            this.leave(id, 'left');
            this.peers.delete(id);
            this.forget(id);
            this.updateWaiting();
            return;
        }
        if (frame.type === 'match:answer') return void this.matchmaking.answer(id, yes);
        if (frame.type === 'match:bot') return this.choose(id, yes);
        if (this.waiting.has(id) && (frame.type === 'belot:bot' || frame.type === 'belot:wait')) return this.answer(id, frame.type === 'belot:bot');
        const table = this.tables.get(id);
        if (!table) return 'join';
        if (frame.type === 'match:more') return void this.more.answer(table, id, yes);
        if (frame.type === 'watch:share') return void this.shows.open(table, id, 0);
        if (frame.type === 'watch:stop') return void this.shows.end(table, id);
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
        this.records.delete(id);
    }

    // ---------------------------------------------------------------- leaving a match

    private away(id: string): void {
        const table = this.tables.get(id);
        if (!table) return;
        table.disconnected();
        if (table.over || !this.tables.has(id)) return;
        for (const other of table.playing()) if (other !== id) this.push(other, 'match:away', { name: this.names.get(id) ?? 'Играч' });
        if (this.counts(table)) this.dropping.set(id, setTimeout(() => (this.dropping.delete(id), this.onQuit?.(id, 'drop')), DROP_MS * this.wait));
    }

    private back(id: string): void {
        clearTimeout(this.dropping.get(id));
        this.dropping.delete(id);
    }

    /** The match counts: nobody has won it yet and both teams have somebody who is not a plain bot. */
    private counts(table: Table): boolean {
        const teams = new Set(table.players.filter((id) => !botName(id)).map((id) => table.team(id)));
        return !table.over && !table.settled && teams.size === 2;
    }

    private opponents(table: Table, id: string): string[] {
        return table.players.filter((other) => table.team(other) !== table.team(id)).map((other) => botName(other) ?? this.names.get(other) ?? 'Играч');
    }

    private tellPlaying(table: Table, on: boolean): void {
        for (const id of table.players) if (this.tables.get(id) === table) this.push(id, 'match:play', { on, opponents: this.opponents(table, id) });
    }

    /** The player leaves for good; an unfinished match is lost. A whole team gone: the others have won. */
    private leave(id: string, why: 'left' | 'time'): void {
        this.matchmaking.gone(id);
        this.stopWaiting(id);
        this.back(id);
        const table = this.tables.get(id);
        if (!table) return;
        const counts = this.counts(table);
        this.tables.delete(id);
        const rest = table.playing().filter((other) => other !== id);
        const rivals = rest.filter((other) => table.team(other) !== table.team(id));
        const won = counts && rivals.length > 0 && rivals.length === rest.length;
        if (counts) {
            this.onOutcome?.({ won: won ? rivals : [], lost: [id], drew: [], against: rivals });
            if (why === 'left') this.onQuit?.(id, 'leave');
        }
        if (won) {
            table.settled = true;
            table.pause();
        }
        const late = this.more.late(table);
        if (won || late === id) this.more.cancel(table);
        table.leave(id);
        if (late === id && !won && table.playing().some(isPerson)) table.resume();
        // asked about somebody else's time and gone: the others decide
        if (!won && late !== undefined && late !== id) this.more.answer(table, id, true);
        const choice = this.choices.get(table);
        if (choice) return this.decided(table, choice, id);
        const people = rivals.filter(isPerson);
        if (won && people.length) {
            const ms = CHOICE_MS * this.wait;
            const asked: Choice = { asked: new Set(people), name: this.names.get(id) ?? 'Играч', until: Date.now() + ms,
                timer: setTimeout(() => [...asked.asked].forEach((other) => this.choose(other, false)), ms) };
            this.choices.set(table, asked);
            for (const other of people) this.ask(other, asked);
        } else for (const other of rest) this.push(other, 'match:gone', { name: this.names.get(id) ?? 'Играч', why });
    }

    private ask(id: string, { name, until }: Choice): void {
        this.push(id, 'match:left', { name, why: 'left', won: true, ms: Math.max(0, until - Date.now()) });
    }

    /** The answer of one who stayed: on with bots in the free seats, or away from the table as a winner. */
    private choose(id: string, yes: boolean): undefined {
        const table = this.tables.get(id);
        const choice = table && this.choices.get(table);
        if (!table || !choice?.asked.has(id)) return;
        if (yes) return this.decided(table, choice, id);
        this.push(id, 'match:end', { won: true, why: 'left' });
        this.leave(id, 'left');
    }

    private decided(table: Table, choice: Choice, id: string): undefined {
        choice.asked.delete(id);
        if (choice.asked.size) return;
        clearTimeout(choice.timer);
        this.choices.delete(table);
        if (table.playing().some(isPerson)) table.resume();
    }

    // ---------------------------------------------------------------- waiting for four

    private join(id: string, peer: ServerPeer): undefined {
        const back = !this.peers.has(id);
        this.peers.set(id, peer);
        const table = this.tables.get(id);
        if (table) {
            this.back(id);
            table.sit(id);
            this.push(id, 'match:play', { on: !table.over, opponents: this.opponents(table, id) });
            if (this.shows.of(table).length) this.push(id, 'watch:shared', this.shows.stateFor(table, id));
            const choice = this.choices.get(table);
            if (choice?.asked.has(id)) this.ask(id, choice);
            this.more.remind(table, id);
            for (const other of table.playing()) if (back && other !== id) this.push(other, 'match:back', { name: this.names.get(id) ?? 'Играч' });
            return;
        }
        if (this.matchmaking.has(id)) return;
        this.waiting.add(id);
        if (this.options.privateBots) this.agreed.add(id);
        this.gather();
    }

    /** Four who may play together: people, or those who agreed to bots with the bots. */
    private gather(): void {
        const people = this.waitingIds.filter((other) => !botName(other));
        const withBots = this.waitingIds.filter((other) => this.agreed.has(other) || botName(other));
        const four = this.matchmaking.gather(people, SEATS.length) ?? this.matchmaking.gather(withBots, SEATS.length);
        if (four) {
            const met = this.options.private || this.options.privateBots || four.filter((id) => !botName(id)).length < 2;
            for (const id of four) this.stopWaiting(id);
            if (met || four.some(botName)) this.seat(four);
            else this.matchmaking.propose(four);
        }
        this.updateWaiting();
    }

    private seat(players: string[]): void {
        const table = new Table(players, this, { ...TABLE_PACE, ...this.options.pace }, this.options.random);
        for (const id of players) {
            this.stopWaiting(id);
            this.tables.set(id, table);
        }
        table.start();
        this.tellPlaying(table, true);
    }

    private stopWaiting(id: string): void {
        for (const list of [this.waiting, this.offered, this.agreed]) list.delete(id);
    }

    private updateWaiting(): void {
        // The bots of a private table have their seats already.
        if (!this.options.private && !this.options.privateBots) this.matchmaking.tellWaiting(this.waitingIds.filter((id) => !botName(id)), SEATS.length);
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

    shown(table: Table): void {
        for (const show of this.shows.of(table)) if (show.peers.size) this.shows.send(show, 'belot:view', table.watchView(show.by));
    }

    late(id: string): void {
        const table = this.tables.get(id)!;
        const others = table.playing().filter((other) => other !== id);
        const done = (yes: boolean) => {
            table.resume();
            if (!yes) this.lost(id);
        };
        if (this.more.ask(table, { id, name: this.names.get(id) ?? 'Играч' }, others, done)) table.pause();
        else this.lost(id);
    }

    /** The time of the move is over for good. */
    private lost(id: string): void {
        this.push(id, 'match:end', { won: false, why: 'time' });
        this.leave(id, 'time');
        this.forget(id);
    }

    over(table: Table, result: BelotResult | null, brokenOff: boolean): void {
        if (!brokenOff) this.tellPlaying(table, false);
        clearTimeout(this.choices.get(table)?.timer);
        this.choices.delete(table);
        this.more.cancel(table);
        this.shows.end(table);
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
        for (const { timer } of this.choices.values()) clearTimeout(timer);
        for (const timer of this.dropping.values()) clearTimeout(timer);
        this.matchmaking.dispose();
        this.more.dispose();
        for (const list of [this.tables, this.peers, this.waiting, this.offered, this.agreed]) list.clear();
    }
}
