import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import { MAX_PLANES, BETTING_MS, CRASHED_MS, FLIGHT_BETS, crashPoint, multiplierAt, timeOf, validSlot } from '../rules';
import type { FlightError, FlightJoined, FlightPhaseName, FlightSeat, FlightView } from './protocol';

/** Time and timers (real ones by default; tests pass their own). */
export interface FlightClock {
    now(): number;
    setTimeout(run: () => void, ms: number): unknown;
    clearTimeout(handle: unknown): void;
}

export const realFlightClock: FlightClock = {
    now: () => Date.now(),
    setTimeout: (run, ms) => setTimeout(run, ms),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export interface FlightServerOptions {
    clock?: FlightClock;
    random?: () => number;
    /** Bots in shared rooms. Ignored for solo sessions. */
    bots?: number;
    /** People in a room before a new one opens. */
    people?: number;
    log?: (line: string) => void;
}

const BOT_NAMES = ['Георги', 'Мария', 'Иван', 'Елена', 'Петър', 'Десислава', 'Николай', 'Радост', 'Стефан', 'Калина'];
/** Bots bet small more often. */
const BOT_BETS = [10, 10, 20, 20, 50, 50, 100, 200];
const HISTORY = 12;

class FlightRefusal extends Error {
    constructor(readonly code: FlightError) {
        super(code);
    }
}

/** A name from the client: trimmed, at most 16 characters. */
function cleanName(value: unknown): string {
    const text = typeof value === 'string' ? [...value.replace(/\s+/g, ' ').trim()].slice(0, 16).join('') : '';
    return text || 'Гост';
}

interface Player extends FlightSeat {
    session: Session | null;
}

class Session implements ServerSession {
    room: Room | null = null;
    player: string | null = null;

    constructor(
        readonly peer: ServerPeer,
        private readonly server: FlightServer,
    ) {}

    receive(message: WireMessage): void {
        this.server.handle(this, message);
    }

    close(): void {
        this.server.drop(this);
    }
}

/**
 * One sky: rounds of betting → flight → the end, again and again while people are in it. The flight's
 * end is rolled at take-off and stays on the server until it comes; cash-outs (by hand or auto) are
 * judged by the server's clock. Bots bet and cash out with their own auto targets.
 */
class Room {
    readonly players = new Map<string, Player>();
    private readonly extra = new Map<string, Player>();
    private readonly limits = new Map<string, number>();
    private aircraft(): Player[] {
        return [...this.players.values(), ...this.extra.values()];
    }

    round = 0;
    phase: FlightPhaseName = 'crashed';
    /** When the phase began (server ms). */
    private since = 0;
    private waitingForBet = false;
    private crash = 1;
    private history: number[] = [];
    private timers: unknown[] = [];
    private running = false;
    private nextId = 1;

    constructor(
        readonly id: string,
        private readonly clock: FlightClock,
        private readonly random: () => number,
        bots: number,
        readonly solo: boolean,
    ) {
        if (solo) return;
        const names = [...BOT_NAMES].sort(() => random() - 0.5);
        for (let i = 0; i < bots; i++) this.add(names[i % names.length], null, true);
    }

    get people(): number {
        return [...this.players.values()].filter((p) => !p.bot).length;
    }

    add(name: string, session: Session | null, bot = false): Player {
        const id = `p${this.nextId++}`;
        const player: Player = { id, owner: id, slot: 0, crashedAt: null, name, bot, bet: null, auto: 0, cashedAt: null, session };
        this.players.set(player.id, player);
        return player;
    }

    remove(id: string): void {
        this.players.delete(id);
        for (const plane of this.extra.values()) if (plane.owner === id) this.extra.delete(plane.id);
        if (!this.people) this.stop();
        else if (this.phase === 'flying') this.progress();
        else this.push();
    }

    /** Starts the rounds (when the first person comes in). */
    start(): void {
        if (this.running) return this.push();
        this.running = true;
        this.betting();
    }

    stop(): void {
        this.running = false;
        for (const t of this.timers) this.clock.clearTimeout(t);
        this.timers = [];
    }

    private later(ms: number, run: () => void): void {
        const handle = this.clock.setTimeout(() => {
            this.timers = this.timers.filter((t) => t !== handle);
            if (this.running) run();
        }, ms);
        this.timers.push(handle);
    }

    // ---------------------------------------------------------------- the round

    private betting(): void {
        this.round++;
        this.phase = 'betting';
        this.since = this.clock.now();
        this.extra.clear();
        this.limits.clear();
        for (const p of this.players.values()) Object.assign(p, { bet: null, auto: 0, cashedAt: null, crashedAt: null });
        // the bots bet at some moment of the betting time
        for (const bot of this.players.values()) {
            if (!bot.bot || this.random() > 0.8) continue;
            this.later(400 + this.random() * (BETTING_MS - 1200), () => {
                bot.bet = BOT_BETS[Math.floor(this.random() * BOT_BETS.length)];
                const r = this.random();
                bot.auto = r < 0.08 ? 10 : r < 0.25 ? 1.2 + this.random() * 0.3 : Math.round((1.4 + this.random() * 2.6) * 10) / 10;
                this.push();
            });
        }
        this.waitingForBet = this.solo;
        if (!this.solo) this.later(BETTING_MS, () => this.takeOff());
        this.push();
    }

    private takeOff(): void {
        this.phase = 'flying';
        this.since = this.clock.now();
        const active = this.aircraft().filter((p) => p.bet !== null);
        this.crash = active.length ? 1 : crashPoint(this.random());
        for (const plane of active) {
            const limit = crashPoint(this.random());
            this.limits.set(plane.id, limit);
            const auto = plane.auto;
            if (auto && auto < limit) {
                this.later(Math.ceil(timeOf(auto)), () => {
                    if (plane.cashedAt !== null || !this.players.has(plane.owner)) return;
                    plane.cashedAt = auto;
                    this.progress();
                });
            }
            this.later(Math.ceil(timeOf(limit)), () => {
                if (plane.cashedAt !== null || !this.players.has(plane.owner)) return;
                plane.crashedAt = limit;
                this.progress();
            });
        }
        if (!active.length) this.later(timeOf(this.crash), () => this.land());
        this.push();
    }

    private progress(): void {
        const planes = this.aircraft().filter((p) => p.bet !== null);
        if (planes.some((p) => p.cashedAt === null && p.crashedAt === null)) return this.push();
        this.crash = Math.max(1, ...planes.map((p) => p.crashedAt ?? p.cashedAt ?? 1));
        this.land();
    }

    next(round: number): void {
        if (!this.solo || this.phase !== 'crashed' || this.round !== round) throw new FlightRefusal('phase');
        for (const handle of this.timers) this.clock.clearTimeout(handle);
        this.timers = [];
        this.betting();
    }

    private land(): void {
        for (const handle of this.timers) this.clock.clearTimeout(handle);
        this.timers = [];
        this.phase = 'crashed';
        this.since = this.clock.now();
        this.history = [this.crash, ...this.history].slice(0, HISTORY);
        this.later(CRASHED_MS, () => this.betting());
        this.push();
    }

    bet(id: string, amount: number, auto: number, slot: number, round: number): void {
        const owner = this.players.get(id);
        if (!owner) throw new FlightRefusal('join');
        if (this.phase !== 'betting' || round !== this.round || (!this.waitingForBet && this.clock.now() - this.since >= BETTING_MS)) throw new FlightRefusal('phase');
        const key = slot === 0 ? id : `${id}:${slot}`;
        if (!validSlot(slot) || (slot === 0 ? owner.bet !== null : this.extra.has(key)) || !FLIGHT_BETS.includes(amount)) throw new FlightRefusal('bet');
        const plane = slot === 0 ? owner : { ...owner, id: key, slot, session: null };
        if (this.waitingForBet) {
            this.waitingForBet = false;
            this.since = this.clock.now();
            this.later(BETTING_MS, () => this.takeOff());
        }
        plane.bet = amount;
        plane.auto = Number.isFinite(auto) && auto >= 1.01 && auto <= 1000 ? Math.round(auto * 100) / 100 : 0;
        if (slot !== 0) this.extra.set(key, plane);
        this.push();
    }

    cancel(id: string, slot: number, round: number): void {
        if (this.phase !== 'betting' || round !== this.round || this.clock.now() - this.since >= BETTING_MS)
            throw new FlightRefusal('phase');
        const key = `${id}:${slot}`;
        const plane = slot === 0 ? this.players.get(id) : this.extra.get(key);
        if (!validSlot(slot) || !plane || plane.bet === null) throw new FlightRefusal('none');
        if (slot) this.extra.delete(key);
        else Object.assign(plane, { bet: null, auto: 0 });
        this.push();
    }

    cashOut(id: string, slot: number, round: number): number {
        if (this.phase !== 'flying' || round !== this.round) throw new FlightRefusal('late');
        const plane = slot === 0 ? this.players.get(id) : this.extra.get(`${id}:${slot}`);
        if (!validSlot(slot) || !plane || plane.bet === null || plane.cashedAt !== null) throw new FlightRefusal('none');
        const elapsed = this.clock.now() - this.since;
        const limit = this.limits.get(plane.id)!;
        if (plane.crashedAt !== null || elapsed >= timeOf(limit)) throw new FlightRefusal('late');
        const m = multiplierAt(elapsed);
        if (m >= limit) throw new FlightRefusal('late');
        plane.cashedAt = plane.auto && plane.auto < limit && elapsed >= timeOf(plane.auto) ? plane.auto : m;
        this.progress();
        return plane.cashedAt;
    }

    view(): FlightView {
        const elapsed = this.clock.now() - this.since;
        const ms = this.waitingForBet ? BETTING_MS : this.phase === 'betting' ? Math.max(0, BETTING_MS - elapsed) : this.phase === 'flying' ? elapsed : Math.max(0, CRASHED_MS - elapsed);
        const seats = this.aircraft().map(({ session: _, ...seat }) => seat);
        return { room: this.id, waitingForBet: this.waitingForBet, round: this.round, phase: this.phase, ms, crash: this.phase === 'crashed' ? this.crash : null, seats, history: this.history };
    }

    /** Everybody connected gets the room as it is now. */
    push(): void {
        const view = this.view();
        for (const p of this.players.values()) p.session?.peer.send({ type: 'flight:view', payload: view, ts: this.clock.now() });
    }
}

/**
 * The server of „Полет“ over any connection: the local transport runs a private round in the page,
 * a WebSocket server can run the same class for people on different phones. A connection joins a room
 * (`flight:join`), bets in the betting time (`flight:bet`), cashes out while it flies (`flight:cashout`)
 * and gets the room after every change (`flight:view`).
 */
export class FlightServer implements LocalServer {
    private readonly rooms = new Map<string, Room>();
    private readonly clock: FlightClock;
    private readonly random: () => number;
    private readonly bots: number;
    private readonly people: number;
    private readonly log: (line: string) => void;
    private nextRoom = 1;

    constructor(options: FlightServerOptions = {}) {
        this.clock = options.clock ?? realFlightClock;
        this.random = options.random ?? Math.random;
        this.bots = options.bots ?? 4;
        this.people = options.people ?? 6;
        this.log = options.log ?? (() => undefined);
    }

    connect(peer: ServerPeer): ServerSession {
        return new Session(peer, this);
    }

    get roomCount(): number {
        return this.rooms.size;
    }

    dispose(): void {
        for (const room of this.rooms.values()) room.stop();
        this.rooms.clear();
    }

    /** @internal from Session */
    handle(session: Session, message: WireMessage): void {
        if (!message || typeof message.type !== 'string') return;
        try {
            const result = this.dispatch(session, message.type, (message.payload ?? {}) as Record<string, unknown>);
            if (message.id) session.peer.send({ type: message.type, payload: result ?? {}, replyTo: message.id, ts: this.clock.now() });
        } catch (err) {
            const code = err instanceof FlightRefusal ? err.code : 'badRequest';
            if (!(err instanceof FlightRefusal)) this.log(`! ${message.type}: ${err instanceof Error ? err.message : String(err)}`);
            if (message.id) session.peer.send({ type: message.type, error: code, replyTo: message.id, ts: this.clock.now() });
        }
    }

    /** @internal from Session: the connection is gone – so is its seat. */
    drop(session: Session): void {
        const { room, player } = session;
        session.room = session.player = null;
        if (!room || !player) return;
        room.remove(player);
        if (!room.people) {
            room.stop();
            this.rooms.delete(room.id);
        }
    }

    private dispatch(session: Session, type: string, p: Record<string, unknown>): unknown {
        switch (type) {
            case 'ping':
                return { now: this.clock.now() };
            case 'flight:join':
                return this.join(session, p.name, p.solo === true);
            case 'flight:next':
                return this.seat(session, (room) => room.next(Number(p.round)));
            case 'flight:cancel':
                return this.seat(session, (room, id) => {
                    const slot = Number(p.slot);
                    room.cancel(id, slot, Number(p.round));
                    return { slot, round: room.round };
                });
            case 'flight:bet':
                return this.seat(session, (room, id) => (room.bet(id, Number(p.amount), Number(p.auto ?? 0), Number(p.slot ?? 0), Number(p.round ?? room.round)), { ok: true }));
            case 'flight:cashout':
                return this.seat(session, (room, id) => ({ multiplier: room.cashOut(id, Number(p.slot ?? 0), Number(p.round ?? room.round)) }));
            case 'flight:leave':
                this.drop(session);
                return { ok: true };
            default:
                throw new Error(`unknown ${type}`);
        }
    }

    private seat<T>(session: Session, run: (room: Room, id: string) => T): T {
        if (!session.room || !session.player) throw new FlightRefusal('join');
        return run(session.room, session.player);
    }

    /** Solo sessions never share a clock, bets or seats with other connections. */
    private join(session: Session, name: unknown, solo: boolean): FlightJoined {
        if (session.room) this.drop(session);
        let room = solo ? undefined : [...this.rooms.values()].find((r) => !r.solo && r.people < this.people);
        if (!room) {
            room = new Room(`r${this.nextRoom++}`, this.clock, this.random, this.bots, solo);
            this.rooms.set(room.id, room);
        }
        const player = room.add(cleanName(name), session);
        session.room = room;
        session.player = player.id;
        this.log(`+ ${player.name} → ${room.id}`);
        room.start();
        return { you: player.id, room: room.id, maxPlanes: MAX_PLANES };
    }
}
