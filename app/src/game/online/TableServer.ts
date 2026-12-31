import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../base/GameNetwork';
import { CHOICE_MS, DROP_MS, Matchmaking, TURN_MS, type MetPlayer, type OpenTable, type Outcome, type PlayerRecord } from './meeting';
import { MoreTime } from './moreTime';
import { Shows } from './watching';
import type { TableCore, TableGame, TableHost, TableStart } from './TableGame';

/** Who sits down: the gateway's identity of a player. */
export interface TableIdentity {
    operator: string;
    player: string;
    name?: string;
    /** The player's id on the site, for a request for friendship; none for players of other operators. */
    contact?: string;
    /** Their games so far; none for a guest. */
    record?: PlayerRecord;
}

export interface TableServerOptions {
    /** Seats reserved by the host in the signed private room ticket. */
    privateBots?: number;
    /** How many play at this private table, bots included; the other seats stay empty (`TableGame.minSeats`). */
    players?: number;
    /** A private room: its people chose each other already. */
    private?: boolean;
    variant?: string;
    random?: () => number;
    /** Multiplies every pause (tests). */
    pace?: number;
    /** Time for a move, ms (tests). */
    turnMs?: number;
    /** Whether bots may fill a table, and after how long the players are asked, ms. Read whenever somebody waits. */
    bots?: () => { enabled: boolean; delay: number };
}

interface Player {
    id: string;
    name: string;
    contact?: string;
    peer: ServerPeer | null;
    table: Table | null;
    seat: number;
    /** The messages of the table, for whoever lost the connection. */
    log: { n: number; message: WireMessage }[];
    sent: number;
    /** While waiting: since when, and the answer to „a game with bots?“. */
    since: number;
    offeredAt: number;
    bots: boolean | null;
    gone?: ReturnType<typeof setTimeout>;
    dropped?: ReturnType<typeof setTimeout>;
}

/** The opponents are gone: whoever stays has won and says whether the game goes on with a bot. */
interface Choice {
    /** The seats that got free meanwhile. */
    free: number[];
    asked: Set<Player>;
    /** Who won, by id, and what the question says. */
    winners: string[];
    question: { name: string; why: Loss };
    until: number;
    timer: ReturnType<typeof setTimeout>;
}

type Loss = 'left' | 'time';

interface Contestant {
    id: string;
    seat: number;
}

interface Table {
    seats: (Player | null)[];
    names: TableStart['players'];
    core: TableCore;
    /** People and bot-players at the start of this game: with one there is nobody to win against. */
    people: number;
    /** The result of this game is known: what happens after it changes nobody's record. */
    settled: boolean;
    choice?: Choice;
    /** Seats that got free while the others are asked about more time for a late player. */
    free: number[];
    empty?: ReturnType<typeof setTimeout>;
    /** The bot-players by seat: the game's own bot plays for them. */
    personas: (Guest | null)[];
}

/** A bot-player of the platform: it sits down under its own name and record, the game's own bot plays for it. */
export interface TablePersona {
    id: string;
    name: string;
    record?: PlayerRecord;
}

/** A bot-player who was found for somebody or sits at a table. */
interface Guest {
    /** Its id in results, like a player's. */
    id: string;
    persona: TablePersona;
    /** Those who came together, and what to do once they are free again. */
    party: { done: () => void };
    timer?: ReturnType<typeof setTimeout>;
}

const BOT_NAMES = ['Иво', 'Рада', 'Марти', 'Деси', 'Крис', 'Нели', 'Филип', 'Ася', 'Виктор', 'Лора', 'Стефан', 'Яна'];
/** After the end of a game a player whose connection broke has this long to come back. */
const AWAY_MS = 25_000;
/** A table where nobody is connected any more waits this long. */
const EMPTY_MS = 60_000;
/** Who does not answer the question about bots goes on waiting without holding the others. */
const ANSWER_MS = 12_000;
const LOG = 400;
const NAME_LENGTH = 24;

/**
 * The server of one game for one pool of players: they wait for each other, meet (`Matchmaking`), sit down, play
 * (`TableGame`), and leave. Whoever leaves an unfinished game or is too slow loses it; a lost connection keeps the seat
 * until the player's own time runs out. One instance per pool; only the authenticated gateway supplies identities.
 *
 * From a player: `table:join` (`{ resume: n }` after a lost connection: the last message they have; without it a page
 * that opens anew gets the unfinished game as it is), `table:bots` (`{ yes }`), `table:event` (`{ event }` for the game),
 * `table:answer`, `table:leave`, and the messages of `meeting.ts`.
 * Watching (`watching.ts`): `watch:share` gives a player a link, `watch:stop` ends it.
 * To a player: `table:waiting` (`{ here, seats }`), `table:botOffer`, `table:start`, `table:view`, `table:left`,
 * `table:clock` (`{ left }`, after `resume`: the time of the running turn now), `table:ask`, `table:hurry`, `table:playing` (a new game was asked for in the middle of this one), `table:search`,
 * `table:closed` (`{ reason }`: `time` lost, `won` the opponents left, `over`, `lost`, `elsewhere`).
 */
export class TableServer implements LocalServer {
    /** Told when somebody's game has a result. */
    onOutcome?: (outcome: Outcome) => void;
    /** Told when somebody leaves an unfinished game or loses the connection during it. */
    onQuit?: (id: string, how: 'leave' | 'drop') => void;
    private readonly players = new Map<string, Player>();
    private readonly records = new Map<string, PlayerRecord>();
    private waiting: Player[] = [];
    /** The bot-players who were found and have not sat down yet. */
    private readonly guests = new Map<string, Guest>();
    private readonly tables = new Set<Table>();
    private readonly random: () => number;
    private readonly variant?: string;
    /** Who sits at a table, and how many of them are people. */
    private readonly party: number;
    private readonly humans: number;
    private readonly pace: number;
    private readonly turnMs: number;
    private readonly meets: boolean;
    private readonly bots: () => { enabled: boolean; delay: number };
    private readonly tick: ReturnType<typeof setInterval>;
    private readonly matchmaking: Matchmaking;
    private readonly more: MoreTime<Table>;
    private readonly shows = new Shows<Table>(
        (table) => table.seats.forEach((player) => player && this.tellShared(player)),
        ({ table, seat }, peer) => {
            peer.send({ type: 'table:start', payload: this.startOf(table, seat, true), ts: Date.now() });
            peer.send({ type: 'table:view', payload: table.core.watchView(seat), ts: Date.now() });
        }
    );

    constructor(readonly game: TableGame, options: TableServerOptions = {}) {
        this.party = Math.min(game.seats, Math.max(game.minSeats ?? game.seats, options.players ?? game.seats));
        this.humans = Math.max(1, this.party - (options.privateBots ?? 0));
        this.meets = !options.private && !options.privateBots;
        this.variant = options.variant;
        this.random = options.random ?? Math.random;
        this.pace = options.pace ?? 1;
        this.turnMs = options.turnMs ?? TURN_MS;
        this.bots = options.bots ?? (() => ({ enabled: true, delay: 60_000 }));
        this.more = new MoreTime((id, type, payload) => this.tell(this.players.get(id), type, payload), this.pace, this.random);
        this.matchmaking = new Matchmaking(
            {
                card: (id) => this.card(id),
                tell: (id, type, payload) => this.tell(this.players.get(id), type, payload),
                seat: (people) => this.seat(people),
                back: (all, by, gone) => {
                    this.release(all);
                    const rest = all.filter((id) => this.players.has(id));
                    const again = [...rest, ...(gone ? [] : [by])].map((id) => this.players.get(id)!);
                    if (!gone) this.wait(this.players.get(by)!);
                    this.waiting = [...again.slice(0, rest.length), ...this.waiting, ...again.slice(rest.length)];
                    this.match();
                },
                again: () => this.match(),
            },
            this.pace
        );
        this.tick = setInterval(() => this.offerBots(), Math.max(20, 1000 * this.pace));
        (this.tick as unknown as { unref?(): void }).unref?.();
    }

    get roomCount(): number {
        return this.tables.size;
    }

    get waitingCount(): number {
        return this.waiting.length;
    }

    /** A player's games so far, after another one. */
    setRecord(id: string, record: PlayerRecord): void {
        if (this.players.has(id)) this.records.set(id, record);
    }

    /** The unfinished game of a player who may be away from it. */
    openTable({ operator, player }: Pick<TableIdentity, 'operator' | 'player'>): OpenTable | null {
        const seated = this.players.get(JSON.stringify([operator, player]));
        if (!seated?.table || !this.running(seated.table)) return null;
        return { left: seated.table.core.clock(seated.seat), opponents: this.opponents(seated) };
    }

    /** A waiting player's rating, if known. */
    ratingOf(id: string): number | undefined {
        return this.records.get(id)?.rating;
    }

    /** One of the two looked for somebody else a moment ago. */
    avoids(a: string, b: string): boolean {
        return this.matchmaking.avoids(a, b);
    }

    /** The people who may sit down together with bot-players now, by id; the first in the queue is always there. */
    get waitingIds(): string[] {
        const group: string[] = [];
        for (const { id } of this.waiting) if (!group.some((other) => this.avoids(id, other))) group.push(id);
        return group.slice(0, this.game.seats - 1);
    }

    /**
     * `waitingIds` meet these bot-players, who take exactly the free seats; `done`: they are free again (somebody looked
     * for other players, or the table is gone). False: the numbers do not fit any more, nobody met.
     */
    seatPlayers(personas: readonly TablePersona[], done: () => void): boolean {
        const people = this.waitingIds;
        if (!people.length || !personas.length || people.length + personas.length !== this.game.seats) return false;
        const party = { done };
        const guests = personas.map((persona): Guest => ({ id: JSON.stringify(['', persona.id]), persona, party }));
        for (const guest of guests) {
            this.guests.set(guest.id, guest);
            // it looks at the others like a person, and plays with everybody
            guest.timer = setTimeout(() => this.matchmaking.answer(guest.id, true), (1200 + Math.random() * 3800) * this.pace);
        }
        this.meet([...people, ...guests.map((guest) => guest.id)]);
        this.tellWaiting();
        return true;
    }

    /** Somebody with a link watches a table (`watching.ts`); null: no such link here. */
    watch(code: string, peer: ServerPeer): { close(): void } | null {
        return this.shows.watch(code, peer);
    }

    private tellShared(player: Player): void {
        this.tell(player, 'watch:shared', this.shows.stateFor(player.table!, player.id));
    }

    connect(peer: ServerPeer, identity?: TableIdentity): ServerSession {
        if (!identity) throw Error('Identity required');
        const id = JSON.stringify([identity.operator, identity.player]);
        return {
            receive: (message) => {
                const error = this.receive(id, peer, identity, message);
                if (message.id) peer.send({ type: message.type, replyTo: message.id, ts: Date.now(), ...(error ? { error } : {}) });
            },
            close: () => {
                const player = this.players.get(id);
                if (player?.peer === peer) this.away(player);
            },
        };
    }

    dispose(): void {
        clearInterval(this.tick);
        this.matchmaking.dispose();
        this.more.dispose();
        for (const table of this.tables) this.close(table);
        for (const player of this.players.values()) this.stopTimers(player);
        this.release([...this.guests.keys()]);
        this.players.clear();
        this.records.clear();
        this.waiting = [];
    }

    // ---------------------------------------------------------------- the players

    private receive(id: string, peer: ServerPeer, identity: TableIdentity, message: WireMessage): string | undefined {
        const payload = message.payload as { resume?: unknown; yes?: unknown } | undefined;
        if (message.type === 'table:join') return this.join(id, peer, identity, payload?.resume);
        const player = this.players.get(id);
        if (!player || player.peer !== peer) return 'join';
        if (message.type === 'table:leave' || message.type === 'match:leave') {
            this.leave(player, 'left');
            return;
        }
        if (message.type === 'match:answer') {
            this.matchmaking.answer(id, payload?.yes === true);
            return;
        }
        if (message.type === 'table:bots') {
            if (!this.waiting.includes(player) || !player.offeredAt) return 'wait';
            player.bots = payload?.yes === true;
            if (!player.bots) this.wait(player);
            this.seatWithBots();
            return;
        }
        if (!player.table) return 'wait';
        if (message.type === 'watch:share') return void this.shows.open(player.table, id, player.seat);
        if (message.type === 'watch:stop') return this.shows.end(player.table, id) as undefined;
        if (message.type === 'match:bot') {
            this.choose(player, payload?.yes === true);
            return;
        }
        if (message.type === 'match:more') {
            this.more.answer(player.table, id, payload?.yes === true);
            return;
        }
        if (!player.table.choice) player.table.core.message(player.seat, message.type, message.payload);
        return;
    }

    private join(id: string, peer: ServerPeer, identity: TableIdentity, resume: unknown): string | undefined {
        let player = this.players.get(id);
        const playing = player?.table && this.running(player.table);
        if (player?.table && (playing || Number.isInteger(resume))) {
            const last = Number.isInteger(resume) ? (resume as number) : null;
            const first = player.log[0]?.n ?? player.sent + 1;
            const missed = last !== null && last + 1 >= first;
            if (!missed && !playing) return this.lost(player, peer);
            if (player.peer !== peer) this.tell(player, 'table:closed', { reason: 'elsewhere' });
            this.sit(player, peer, missed ? last : null);
            return;
        }
        if (Number.isInteger(resume)) return this.lost(player, peer);
        // a new page of the same player: the old one is closed
        if (player) {
            const old = player.peer;
            this.leave(player, 'left');
            if (old && old !== peer) old.send({ type: 'table:closed', payload: { reason: 'elsewhere' }, ts: Date.now() });
        }
        const name = String(identity.name ?? '').trim().slice(0, NAME_LENGTH) || 'Играч';
        player = { id, name, contact: identity.contact, peer, table: null, seat: 0, log: [], sent: 0, since: 0, offeredAt: 0, bots: null };
        this.players.set(id, player);
        if (identity.record) this.records.set(id, identity.record);
        this.wait(player);
        this.waiting.push(player);
        this.match();
        return;
    }

    /** The player is back at their table; `last`: the last message they have, null: a page that has nothing. */
    private sit(player: Player, peer: ServerPeer, last: number | null): void {
        const table = player.table!;
        const wasAway = !player.peer;
        this.stopTimers(player);
        clearTimeout(table.empty);
        player.peer = peer;
        if (last === null) {
            player.log = [];
            this.start(player);
            table.core.show(player.seat);
        } else {
            for (const { n, message } of player.log) if (n > last) peer.send(message);
            // the clocks in these messages are from when they were sent
            const left = table.core.turnLeft();
            if (left !== null) this.tell(player, 'table:clock', { left });
        }
        this.tellPlaying(player);
        if (this.shows.of(table).length) this.tellShared(player);
        if (wasAway) for (const other of this.others(player)) this.tell(other, 'match:back', { name: player.name });
        if (table.choice?.asked.has(player)) this.ask(player, table.choice);
        this.more.remind(table, player.id);
    }

    /** The table went on (or away) without them: the page starts anew. */
    private lost(player: Player | undefined, peer: ServerPeer): undefined {
        if (player) this.leave(player, 'left');
        peer.send({ type: 'table:closed', payload: { reason: 'lost' }, ts: Date.now() });
        return undefined;
    }

    /** The connection is gone. An unfinished game waits: the player's own clock goes on. */
    private away(player: Player): void {
        player.peer = null;
        const { table } = player;
        if (!table) return this.leave(player, 'left');
        if (!this.running(table)) {
            player.gone = setTimeout(() => this.leave(player, 'left'), AWAY_MS * this.pace);
            return;
        }
        if (table.people > 1 && !table.settled) player.dropped = setTimeout(() => this.onQuit?.(player.id, 'drop'), DROP_MS * this.pace);
        for (const other of this.others(player)) this.tell(other, 'match:away', { name: player.name });
        if (table.seats.some((p) => p?.peer)) return;
        clearTimeout(table.empty);
        table.empty = setTimeout(() => {
            for (const p of table.seats) if (p) this.forget(p);
            this.close(table);
        }, EMPTY_MS * this.pace);
    }

    private stopTimers(player: Player): void {
        clearTimeout(player.gone);
        clearTimeout(player.dropped);
    }

    private forget(player: Player): void {
        this.stopTimers(player);
        this.players.delete(player.id);
        this.records.delete(player.id);
        player.table = null;
    }

    /** The player goes for good; from an unfinished game with other people it is a loss. */
    private leave(player: Player, why: Loss): void {
        this.matchmaking.gone(player.id);
        const { table, seat } = player;
        const others = table ? this.others(player) : [];
        this.forget(player);
        if (this.waiting.includes(player)) {
            this.waiting = this.waiting.filter((p) => p !== player);
            this.tellWaiting();
        }
        if (!table) return;
        const counts = this.running(table) && !table.settled && table.people > 1;
        const out = table.core.out?.(seat) ?? false;
        table.seats[seat] = null;
        const rest = this.contestants(table);
        const winners = counts && !out ? this.winners(table, seat, rest) : [];
        if (counts) {
            const against = rest.filter((p) => !this.partners(seat, p.seat)).map((p) => p.id);
            this.onOutcome?.({ won: winners.map((p) => p.id), lost: [player.id], drew: [], against });
            if (why === 'left' && !out) this.onQuit?.(player.id, 'leave');
        }
        if (!others.length) return this.close(table);
        for (const other of others) this.send(other, 'table:left', { seat: this.relative(seat, other), name: player.name, why });
        for (const show of this.shows.of(table)) this.shows.send(show, 'table:left', { name: player.name, why });
        if (table.choice) {
            table.choice.free.push(seat);
            return this.choose(player, false);
        }
        const late = this.more.late(table);
        if (winners.length || late === player.id) this.more.cancel(table);
        table.free.push(seat);
        if (winners.length) return this.offerBot(table, winners, others, { name: player.name, why });
        // the others are still asked about somebody else: the table stands until then
        if (late !== undefined && late !== player.id) return this.more.answer(table, player.id, true);
        this.free(table);
    }

    /** The game goes on without those who left. */
    private free(table: Table): void {
        for (const seat of table.free.splice(0)) table.core.seatLeft(seat);
    }

    /** The player's time ran out: they lose, unless everybody else who plays gives them more. */
    private late(table: Table, player: Player | null): void {
        if (!player || table.choice) return;
        const others = this.contestants(table).filter((p) => p.id !== player.id && !table.core.out?.(p.seat));
        const ids = (people: boolean) => others.filter((p) => (table.seats[p.seat] !== null) === people).map((p) => p.id);
        const done = (yes: boolean) => {
            if (!yes) return this.dismiss(player, 'time');
            this.free(table);
            table.core.resume();
        };
        if (this.more.ask(table, player, ids(true), done, ids(false))) table.core.pause();
        else this.dismiss(player, 'time');
    }

    private others(player: Player): Player[] {
        return player.table!.seats.filter((p): p is Player => p !== null && p !== player);
    }

    private opponents(player: Player): string[] {
        const { seats, personas, names } = player.table!;
        return names.flatMap(({ name }, seat) => (seat !== player.seat && (seats[seat] || personas[seat]) && !this.partners(player.seat, seat) ? [name] : []));
    }

    /** Everybody whose games are counted: the people and the bot-players at the table. */
    private contestants(table: Table): Contestant[] {
        return table.seats.flatMap((p, seat) => { const one = p ?? table.personas[seat]; return one ? [{ id: one.id, seat }] : []; });
    }

    private partners(a: number, b: number): boolean {
        return Boolean(this.game.teams) && a % 2 === b % 2;
    }

    /** The game at the table has not ended. */
    private running(table: Table): boolean {
        return !table.core.over;
    }

    private close(table: Table): void {
        clearTimeout(table.empty);
        clearTimeout(table.choice?.timer);
        this.more.cancel(table);
        this.shows.end(table);
        table.core.dispose();
        this.tables.delete(table);
        for (const party of new Set(table.personas.map((guest) => guest?.party))) party?.done();
    }

    /** These bot-players do not sit down after all. */
    private release(ids: string[]): void {
        const parties = new Set<Guest['party']>();
        for (const id of ids) {
            const guest = this.guests.get(id);
            if (!guest) continue;
            clearTimeout(guest.timer);
            this.guests.delete(id);
            parties.add(guest.party);
        }
        for (const party of parties) party.done();
    }

    // ---------------------------------------------------------------- the opponents left

    /** Who has won now that `seat` is free: the people who still play, if they are all on one side and not on that one. */
    private winners(table: Table, seat: number, rest: Contestant[]): Contestant[] {
        const active = rest.filter((p) => !table.core.out?.(p.seat));
        const oneSide = active.every((p) => p === active[0] || this.partners(p.seat, active[0].seat));
        return active.length && oneSide && !this.partners(seat, active[0].seat) ? active : [];
    }

    private offerBot(table: Table, winners: Contestant[], asked: Player[], question: Choice['question']): void {
        table.settled = true;
        table.core.pause();
        const ms = CHOICE_MS * this.pace;
        table.choice = {
            free: table.free.splice(0), asked: new Set(asked), winners: winners.map((p) => p.id), question, until: Date.now() + ms,
            timer: setTimeout(() => [...table.choice!.asked].forEach((p) => this.choose(p, false)), ms),
        };
        for (const player of asked) this.ask(player, table.choice);
    }

    private ask(player: Player, { winners, question, until }: Choice): void {
        this.tell(player, 'match:left', { ...question, won: winners.includes(player.id), ms: Math.max(0, until - Date.now()) });
    }

    /** The answer to `match:left`; once everybody answered the game goes on with whoever stays. */
    private choose(player: Player, yes: boolean): void {
        const table = player.table ?? [...this.tables].find((t) => t.choice?.asked.has(player));
        const choice = table?.choice;
        if (!table || !choice?.asked.delete(player)) return;
        if (!yes && player.table) {
            this.tell(player, 'table:closed', { reason: choice.winners.includes(player.id) ? 'won' : 'over' });
            table.seats[player.seat] = null;
            choice.free.push(player.seat);
            this.forget(player);
        }
        if (choice.asked.size) return;
        clearTimeout(choice.timer);
        table.choice = undefined;
        if (!table.seats.some(Boolean)) return this.close(table);
        for (const seat of choice.free) table.core.seatLeft(seat);
    }

    // ---------------------------------------------------------------- messages

    private relative(seat: number, viewer: Player): number {
        return (seat - viewer.seat + this.game.seats) % this.game.seats;
    }

    /** A message of the table: numbered and kept, so a broken connection loses nothing. */
    private send(player: Player, type: string, payload: unknown): void {
        const n = ++player.sent;
        const message: WireMessage = { type, payload: { ...(payload as object), n }, ts: Date.now() };
        player.log.push({ n, message });
        if (player.log.length > LOG) player.log.shift();
        player.peer?.send(message);
    }

    /** A message only for now. */
    private tell(player: Player | undefined, type: string, payload: unknown): void {
        player?.peer?.send({ type, payload, ts: Date.now() });
    }

    private tellPlaying(player: Player): void {
        this.tell(player, 'match:play', { on: this.running(player.table!), opponents: this.opponents(player) });
    }

    private card(id: string): MetPlayer {
        const guest = this.guests.get(id)?.persona;
        return guest ? { name: guest.name, record: guest.record } : { name: this.players.get(id)?.name ?? 'Играч', record: this.records.get(id) };
    }

    // ---------------------------------------------------------------- waiting

    private wait(player: Player): void {
        player.since = Date.now();
        player.offeredAt = 0;
        player.bots = null;
    }

    private tellWaiting(): void {
        // The bots of a private table have their seats already.
        if (this.meets) this.matchmaking.tellWaiting(this.waiting.map((p) => p.id), this.party);
        const here = this.waiting.length + this.party - this.humans;
        for (const p of this.waiting) this.tell(p, 'table:waiting', { here: Math.min(here, this.party - 1), seats: this.party });
    }

    /** Brings the waiting people together as long as there are enough. */
    private match(): void {
        for (;;) {
            const group = this.matchmaking.gather(this.waiting.map((p) => p.id), this.humans);
            if (!group) break;
            this.meet(group);
        }
        this.tellWaiting();
        this.seatWithBots();
    }

    private meet(ids: string[]): void {
        this.waiting = this.waiting.filter((p) => !ids.includes(p.id));
        if (this.meets && ids.length > 1) this.matchmaking.propose(ids);
        else this.seat(ids);
    }

    /** Asks whoever has waited long enough whether bots may take the free seats. */
    private offerBots(): void {
        if (!this.waiting.length) return;
        const { enabled, delay } = this.bots();
        if (!enabled) return;
        const now = Date.now();
        for (const p of this.waiting) {
            if (p.offeredAt || now - p.since < delay * this.pace) continue;
            p.offeredAt = now;
            this.tell(p, 'table:botOffer', { here: Math.min(this.waiting.length, this.game.seats - 1), seats: this.game.seats });
        }
        this.seatWithBots();
    }

    /** Starts a table with bots for those who agreed, once the others who were asked have answered (or are slow). */
    private seatWithBots(): void {
        const ready = this.waiting.filter((p) => p.bots);
        if (!ready.length) return;
        const now = Date.now();
        const asked = Math.max(...ready.map((p) => p.offeredAt));
        if (this.waiting.some((p) => p.bots === null && now - asked < ANSWER_MS * this.pace)) return;
        const group: Player[] = [];
        for (const p of ready) if (group.length < this.game.seats && !group.some((other) => this.matchmaking.avoids(p.id, other.id))) group.push(p);
        this.meet(group.map((p) => p.id));
        this.tellWaiting();
    }

    /** `ids`: people and bot-players; the seats left over are for plain bots. */
    private seat(ids: string[]): void {
        const people = ids.flatMap((id) => this.players.get(id) ?? []);
        const guests = ids.flatMap((id) => this.guests.get(id) ?? []);
        for (const guest of guests) {
            clearTimeout(guest.timer);
            this.guests.delete(guest.id);
        }
        const places: (Player | null)[] = Array.from({ length: this.party }, (_, i) => people[i] ?? null);
        const names = [...BOT_NAMES];
        for (const list of [places, names]) {
            for (let i = list.length - 1; i > 0; i--) {
                const j = Math.floor(this.random() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
        }
        // two at a table for four sit opposite each other
        const apart = this.party * 2 === this.game.seats ? 2 : 1;
        const taken = places.map((_, i) => i * apart);
        const seats = Array.from({ length: this.game.seats }, (_, seat) => places[taken.indexOf(seat)] ?? null);
        const empty = seats.flatMap((_, seat) => (taken.includes(seat) ? [] : [seat]));
        const personas = seats.map((p, seat) => (p || empty.includes(seat) ? null : guests.shift() ?? null));
        const table = {
            seats, personas, people: ids.length, settled: false, free: [] as number[],
            names: seats.map((p, i) => {
                if (p) return { name: p.name, bot: false, contact: p.contact };
                if (empty.includes(i)) return { name: '', bot: false, empty: true };
                const persona = personas[i]?.persona;
                return persona ? { name: persona.name, bot: false, contact: persona.id } : { name: 'Бот ' + names[i], bot: true };
            }),
        } as Table;
        const everybody = () => table.seats.filter((p): p is Player => p !== null);
        const host: TableHost = {
            variant: this.variant,
            random: this.random,
            pace: this.pace,
            turnMs: this.turnMs,
            people: ids.length,
            empty,
            isHuman: (seat) => table.seats[seat] !== null,
            isPresent: (seat) => Boolean(table.seats[seat]?.peer),
            send: (seat, type, payload) => {
                const player = table.seats[seat];
                if (player) this.send(player, type, payload);
            },
            stream: (seat, type, payload) => this.tell(table.seats[seat] ?? undefined, type, payload),
            watched: () => this.shows.of(table).filter((show) => show.peers.size).map((show) => show.seat),
            showWatchers: (seat, type, payload) => {
                for (const show of this.shows.of(table)) if (show.seat === seat) this.shows.send(show, type, payload);
            },
            dismiss: (seat) => this.dismiss(table.seats[seat], 'over'),
            forfeit: (seat) => this.late(table, table.seats[seat]),
            finish: (winners) => {
                if (winners && !table.settled && table.people > 1) {
                    const ids = (test: (seat: number) => boolean) => this.contestants(table).filter((p) => test(p.seat)).map((p) => p.id);
                    const draw = !winners.length;
                    this.onOutcome?.({ won: ids((s) => winners.includes(s)), lost: ids((s) => !draw && !winners.includes(s)), drew: draw ? ids(() => true) : [] });
                }
                table.settled = true;
                for (const player of everybody()) this.tellPlaying(player);
            },
            begin: () => {
                table.settled = false;
                table.people = this.contestants(table).length;
                for (const player of everybody()) this.tellPlaying(player);
            },
        };
        table.core = this.game.create(host);
        this.tables.add(table);
        for (const player of everybody()) {
            player.table = table;
            player.seat = table.seats.indexOf(player);
            player.log = [];
            player.sent = 0;
            this.start(player);
        }
        table.core.start();
        for (const player of everybody()) this.tellPlaying(player);
        this.tellWaiting();
    }

    private start(player: Player): void {
        this.send(player, 'table:start', this.startOf(player.table!, player.seat));
    }

    /** `watched`: for a viewer, who asks nobody for friendship. */
    private startOf({ names }: Table, seat: number, watched = false): TableStart {
        const players = names.map((_, i) => names[(seat + i) % this.game.seats]).map((one) => (watched ? { name: one.name, bot: one.bot } : one));
        return {
            players,
            names: this.game.names.flatMap((words, i) => [words].flat().map((word): [string, string] => [word, players[i + 1].name])),
        };
    }

    private dismiss(player: Player | null, reason: 'over' | 'time'): void {
        if (!player) return;
        this.tell(player, 'table:closed', { reason });
        this.leave(player, 'time');
    }
}
