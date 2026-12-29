import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../base/GameNetwork';
import type { TableCore, TableGame, TableHost, TableStart } from './TableGame';

/** Who sits down: the gateway's identity of a player. */
export interface TableIdentity {
    operator: string;
    player: string;
    name?: string;
    /** The player's id on the site, for a request for friendship; none for players of other operators. */
    contact?: string;
}

export interface TableServerOptions {
    /** Seats reserved by the host in the signed private room ticket. */
    privateBots?: number;
    variant?: string;
    random?: () => number;
    /** Multiplies every pause (tests). */
    pace?: number;
    /** So many turns in a row not played: the seat goes to a bot (default 3). */
    patience?: number;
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
}

interface Table {
    seats: (Player | null)[];
    names: { name: string; bot: boolean; contact?: string }[];
    core: TableCore;
    /** Told once the table is gone: its bot-players are free again. */
    done?: () => void;
}

/** A bot-player of the platform: it sits down under its own name, the game's own bot plays for it. */
export interface TablePersona {
    id: string;
    name: string;
}

const BOT_NAMES = ['Иво', 'Рада', 'Марти', 'Деси', 'Крис', 'Нели', 'Филип', 'Ася', 'Виктор', 'Лора', 'Стефан', 'Яна'];
/** A player whose connection broke has this long to come back; then a bot takes the seat. */
const AWAY_MS = 25_000;
/** Who does not answer the question about bots goes on waiting without holding the others. */
const ANSWER_MS = 12_000;
const LOG = 400;
const NAME_LENGTH = 24;

/**
 * The server of one game for one pool of players: they wait for each other, sit down, play (`TableGame`), and leave.
 * One instance per pool; only the authenticated gateway supplies identities.
 *
 * From a player: `table:join` (`{ resume: n }` after a lost connection: the last message they have), `table:bots`
 * (`{ yes }`), `table:event` (`{ event }` for the game), `table:answer`, `table:leave`.
 * To a player: `table:waiting` (`{ here, seats }`), `table:botOffer`, `table:start`, `table:view`, `table:left`,
 * `table:ask`, `table:hurry`, `table:playing` (a new game was asked for in the middle of this one), `table:search`, `table:closed` (`{ reason }`).
 */
export class TableServer implements LocalServer {
    private readonly players = new Map<string, Player>();
    private waiting: Player[] = [];
    private readonly tables = new Set<Table>();
    private readonly random: () => number;
    private readonly variant?: string;
    private readonly humans: number;
    private readonly pace: number;
    private readonly patience: number;
    private readonly bots: () => { enabled: boolean; delay: number };
    private readonly tick: ReturnType<typeof setInterval>;

    constructor(readonly game: TableGame, options: TableServerOptions = {}) {
        this.humans = Math.max(1, game.seats - (options.privateBots ?? 0));
        this.variant = options.variant;
        this.random = options.random ?? Math.random;
        this.pace = options.pace ?? 1;
        this.patience = options.patience ?? 3;
        this.bots = options.bots ?? (() => ({ enabled: true, delay: 10_000 }));
        this.tick = setInterval(() => this.offerBots(), Math.max(20, 1000 * this.pace));
        (this.tick as unknown as { unref?(): void }).unref?.();
    }

    get roomCount(): number {
        return this.tables.size;
    }

    get waitingCount(): number {
        return this.waiting.length;
    }

    /** Who waits for others, by id. */
    get waitingIds(): string[] {
        return this.waiting.map((p) => p.id);
    }

    /**
     * Everybody who waits sits down with these bot-players, who take exactly the free seats; `done`: the table is gone.
     * False: the numbers do not fit any more, nobody sat down.
     */
    seatPlayers(personas: readonly TablePersona[], done: () => void): boolean {
        if (!this.waiting.length || !personas.length || this.waiting.length + personas.length !== this.game.seats) return false;
        this.seat([...this.waiting], personas, done);
        return true;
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
        for (const table of this.tables) this.close(table);
        for (const player of this.players.values()) clearTimeout(player.gone);
        this.players.clear();
        this.waiting = [];
    }

    // ---------------------------------------------------------------- the players

    private receive(id: string, peer: ServerPeer, identity: TableIdentity, message: WireMessage): string | undefined {
        const payload = message.payload as { resume?: unknown; yes?: unknown } | undefined;
        if (message.type === 'table:join') return this.join(id, peer, identity, payload?.resume);
        const player = this.players.get(id);
        if (!player || player.peer !== peer) return 'join';
        if (message.type === 'table:leave') {
            this.leave(player);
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
        player.table.core.message(player.seat, message.type, message.payload);
        return;
    }

    private join(id: string, peer: ServerPeer, identity: TableIdentity, resume: unknown): string | undefined {
        let player = this.players.get(id);
        if (player?.table && Number.isInteger(resume)) {
            const last = resume as number;
            const first = player.log[0]?.n ?? player.sent + 1;
            if (last + 1 < first) return this.lost(player, peer);
            player.peer?.send({ type: 'table:closed', payload: { reason: 'elsewhere' }, ts: Date.now() });
            clearTimeout(player.gone);
            player.peer = peer;
            for (const { n, message } of player.log) if (n > last) peer.send(message);
            return;
        }
        if (Number.isInteger(resume)) return this.lost(player, peer);
        // a new page of the same player: the old one is closed, an unfinished game goes to a bot
        if (player) {
            const old = player.peer;
            this.leave(player);
            if (old && old !== peer) old.send({ type: 'table:closed', payload: { reason: 'elsewhere' }, ts: Date.now() });
        }
        const name = String(identity.name ?? '').trim().slice(0, NAME_LENGTH) || 'Играч';
        player = { id, name, contact: identity.contact, peer, table: null, seat: 0, log: [], sent: 0, since: 0, offeredAt: 0, bots: null };
        this.players.set(id, player);
        this.wait(player);
        this.waiting.push(player);
        if (this.waiting.length >= this.humans) this.seat(this.waiting.slice(0, this.humans));
        else this.tellWaiting();
        return;
    }

    /** The table went on (or away) without them: the page starts anew. */
    private lost(player: Player | undefined, peer: ServerPeer): undefined {
        if (player) this.leave(player);
        peer.send({ type: 'table:closed', payload: { reason: 'lost' }, ts: Date.now() });
        return undefined;
    }

    private away(player: Player): void {
        player.peer = null;
        if (!player.table) return this.leave(player);
        // nobody holds an empty table
        player.gone = setTimeout(() => this.leave(player), AWAY_MS * this.pace);
    }

    private leave(player: Player): void {
        clearTimeout(player.gone);
        this.players.delete(player.id);
        if (this.waiting.includes(player)) {
            this.waiting = this.waiting.filter((p) => p !== player);
            this.tellWaiting();
        }
        const table = player.table;
        player.table = null;
        if (!table) return;
        table.seats[player.seat] = null;
        const rest = table.seats.filter((p) => p !== null);
        if (!rest.length) return this.close(table);
        for (const other of rest) this.send(other, 'table:left', { seat: this.relative(player.seat, other), name: player.name });
        table.core.seatLeft(player.seat);
    }

    private close(table: Table): void {
        table.core.dispose();
        this.tables.delete(table);
        table.done?.();
    }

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

    // ---------------------------------------------------------------- waiting

    private wait(player: Player): void {
        player.since = Date.now();
        player.offeredAt = 0;
        player.bots = null;
    }

    private tellWaiting(): void {
        // The bots of a private table have their seats already.
        const here = this.waiting.length + this.game.seats - this.humans;
        for (const p of this.waiting) p.peer?.send({ type: 'table:waiting', payload: { here, seats: this.game.seats }, ts: Date.now() });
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
            p.peer?.send({ type: 'table:botOffer', payload: { here: this.waiting.length, seats: this.game.seats }, ts: now });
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
        this.seat(ready.slice(0, this.game.seats));
    }

    /** `personas`: whose names the seats without people carry, instead of „Бот …“. */
    private seat(people: Player[], personas: readonly TablePersona[] = [], done?: () => void): void {
        this.waiting = this.waiting.filter((p) => !people.includes(p));
        const seats: (Player | null)[] = Array.from({ length: this.game.seats }, (_, i) => people[i] ?? null);
        const names = [...BOT_NAMES];
        for (const list of [seats, names]) {
            for (let i = list.length - 1; i > 0; i--) {
                const j = Math.floor(this.random() * (i + 1));
                [list[i], list[j]] = [list[j], list[i]];
            }
        }
        const guests = [...personas];
        const nameOf = (p: Player | null, i: number) => {
            if (p) return { name: p.name, bot: false, contact: p.contact };
            const persona = guests.shift();
            return persona ? { name: persona.name, bot: false, contact: persona.id } : { name: 'Бот ' + names[i], bot: true };
        };
        const table = { seats, names: seats.map(nameOf), done } as Table;
        const host: TableHost = {
            variant: this.variant,
            random: this.random,
            pace: this.pace,
            patience: this.patience,
            people: people.length,
            isHuman: (seat) => table.seats[seat] !== null,
            isPresent: (seat) => Boolean(table.seats[seat]?.peer),
            send: (seat, type, payload) => {
                const player = table.seats[seat];
                if (player) this.send(player, type, payload);
            },
            stream: (seat, type, payload) => table.seats[seat]?.peer?.send({ type, payload, ts: Date.now() }),
            dismiss: (seat, reason) => {
                const player = table.seats[seat];
                if (!player) return;
                player.peer?.send({ type: 'table:closed', payload: { reason }, ts: Date.now() });
                this.leave(player);
            },
        };
        table.core = this.game.create(host);
        this.tables.add(table);
        seats.forEach((player, seat) => {
            if (!player) return;
            player.table = table;
            player.seat = seat;
            player.log = [];
            player.sent = 0;
            const players = table.names.map((_, i) => table.names[(seat + i) % this.game.seats]);
            const start: TableStart = {
                players,
                names: this.game.names.flatMap((words, i) => [words].flat().map((word): [string, string] => [word, players[i + 1].name])),
            };
            this.send(player, 'table:start', start);
        });
        table.core.start();
        this.tellWaiting();
    }
}
