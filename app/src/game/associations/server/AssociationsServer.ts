import type { LocalServer, ServerPeer, ServerSession, WireMessage } from '../../base/GameNetwork';
import type { AssociationsRules } from '../rules';
import type { Joined, RoomInfo } from './protocol';
import { Room, RoomError, realClock, type Clock } from './Room';

export interface ServerOptions {
    clock?: Clock;
    random?: () => number;
    /** Unguessable session tokens; default: crypto.randomUUID. */
    token?: () => string;
    rules?: Partial<AssociationsRules>;
    /** A room with nobody connected (or a finished game) is removed after this long, ms. */
    roomTtl?: number;
    botDelay?: [number, number];
    /** Most rooms at once (protects the server). */
    maxRooms?: number;
    log?: (line: string) => void;
}

const CODE_LENGTH = 6;

/** A room's own name (from the lobby form), trimmed to 24 characters, or null. */
function roomTitle(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const clean = [...value.replace(/\s+/g, ' ').trim()].slice(0, 24).join('');
    return clean || null;
}

function randomToken(): string {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (c?.randomUUID) return c.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/** One connection: which player of which room it speaks for (after create / join / resume). */
class Session implements ServerSession {
    room: Room | null = null;
    player: string | null = null;

    constructor(
        readonly peer: ServerPeer,
        private readonly server: AssociationsServer,
    ) {}

    receive(message: WireMessage): void {
        this.server.handle(this, message);
    }

    close(): void {
        this.server.drop(this);
    }
}

/**
 * The authoritative server of „Съзвучия“ over any connection: core's mock transport runs it in the page
 * (demo), `server/associations` runs it behind a real WebSocket. It checks who sends what (a connection
 * speaks only for the seat it joined or resumed), refuses anything out of turn, and after every change
 * sends each connected player the view meant for them – never the target or other answers before the reveal.
 */
export class AssociationsServer implements LocalServer {
    private readonly rooms = new Map<string, Room>();
    private readonly sessions = new Set<Session>();
    private readonly clock: Clock;
    private readonly random: () => number;
    private readonly token: () => string;
    private readonly roomTtl: number;
    private readonly maxRooms: number;
    private readonly log: (line: string) => void;
    private sweeping: (() => void) | null = null;

    constructor(private readonly options: ServerOptions = {}) {
        this.clock = options.clock ?? realClock;
        this.random = options.random ?? Math.random;
        this.token = options.token ?? randomToken;
        this.roomTtl = options.roomTtl ?? 15 * 60_000;
        this.maxRooms = options.maxRooms ?? 500;
        this.log = options.log ?? (() => undefined);
    }

    connect(peer: ServerPeer): ServerSession {
        const session = new Session(peer, this);
        this.sessions.add(session);
        this.scheduleSweep();
        return session;
    }

    /** Rooms still open (for tests). */
    get roomCount(): number {
        return this.rooms.size;
    }

    room(code: string): Room | undefined {
        return this.rooms.get(code);
    }

    dispose(): void {
        this.sweeping?.();
        for (const room of this.rooms.values()) room.dispose();
        this.rooms.clear();
        this.sessions.clear();
    }

    // ---------------------------------------------------------------- messages

    /** @internal from Session */
    handle(session: Session, message: WireMessage): void {
        if (!message || typeof message.type !== 'string') return;
        try {
            const result = this.dispatch(session, message.type, (message.payload ?? {}) as Record<string, unknown>);
            if (message.id) session.peer.send({ type: message.type, payload: result ?? {}, replyTo: message.id, ts: this.clock.now() });
        } catch (err) {
            const code = err instanceof RoomError ? err.code : 'badRequest';
            if (!(err instanceof RoomError)) this.log(`! ${message.type}: ${err instanceof Error ? err.message : String(err)}`);
            if (message.id) session.peer.send({ type: message.type, error: code, replyTo: message.id, ts: this.clock.now() });
        }
    }

    /** @internal from Session: the connection is gone – the seat stays, it is only offline. */
    drop(session: Session): void {
        this.sessions.delete(session);
        const { room, player } = session;
        if (!room || !player) return;
        session.room = session.player = null;
        if (!this.sessionOf(room, player)) room.setConnected(player, false);
    }

    private dispatch(session: Session, type: string, p: Record<string, unknown>): unknown {
        switch (type) {
            case 'ping':
                return { now: this.clock.now() };
            case 'room:list':
                return [...this.rooms.values()].filter((r) => r.phase === 'lobby' && r.hasPeople && r.info.players < r.info.maxPlayers).map((r): RoomInfo => r.info);
            case 'room:create':
                return this.create(session, p.name, p.room);
            case 'room:join':
                return this.join(session, p.code, p.name);
            case 'room:resume':
                return this.resume(session, p.token);
            case 'room:leave': {
                const { room, player } = this.seat(session);
                session.room = session.player = null;
                room.leave(player);
                return {};
            }
            case 'room:bot': {
                const { room, player } = this.seat(session);
                room.addBot(player);
                return {};
            }
            case 'room:start': {
                const { room, player } = this.seat(session);
                room.start(player);
                return {};
            }
            case 'game:clues': {
                const { room, player } = this.seat(session);
                room.submitClues(player, p.round, p.cards, p.clues);
                return {};
            }
            case 'game:guess': {
                const { room, player } = this.seat(session);
                room.submitGuess(player, p.round, p.cards);
                return {};
            }
            default:
                throw new RoomError('badRequest');
        }
    }

    private create(session: Session, name: unknown, title?: unknown): Joined {
        if (this.rooms.size >= this.maxRooms) throw new RoomError('full');
        const code = this.newCode();
        const room = new Room({
            code,
            name: roomTitle(title) ?? `Стая ${code}`,
            clock: this.clock,
            random: this.random,
            token: this.token,
            rules: this.options.rules,
            botDelay: this.options.botDelay,
            onChange: (r) => this.broadcast(r),
        });
        // A bad name must not leave an empty room behind: join first, keep the room only if it worked.
        const player = room.join(name);
        this.rooms.set(code, room);
        this.log(`+ room ${code}`);
        return this.bind(session, room, player);
    }

    private join(session: Session, code: unknown, name: unknown): Joined {
        const room = typeof code === 'string' ? this.rooms.get(code.trim()) : undefined;
        if (!room) throw new RoomError('notFound');
        return this.bind(session, room, room.join(name));
    }

    private resume(session: Session, token: unknown): Joined {
        for (const room of this.rooms.values()) {
            const player = room.playerByToken(token);
            if (!player) continue;
            // the newest connection wins: an old tab of the same seat stops speaking for it
            const old = this.sessionOf(room, player);
            if (old && old !== session) old.room = old.player = null;
            const joined = this.bind(session, room, player);
            room.setConnected(player, true);
            return joined;
        }
        throw new RoomError('expired');
    }

    private bind(session: Session, room: Room, player: string): Joined {
        if (session.room && session.player && (session.room !== room || session.player !== player)) session.room.leave(session.player);
        session.room = room;
        session.player = player;
        this.sendView(session);
        return { code: room.code, token: room.tokenOf(player), player };
    }

    private seat(session: Session): { room: Room; player: string } {
        if (!session.room || !session.player || !this.rooms.has(session.room.code)) throw new RoomError('notInRoom');
        return { room: session.room, player: session.player };
    }

    private sessionOf(room: Room, player: string): Session | undefined {
        for (const s of this.sessions) if (s.room === room && s.player === player) return s;
        return undefined;
    }

    private broadcast(room: Room): void {
        for (const s of this.sessions) if (s.room === room) this.sendView(s);
    }

    private sendView(session: Session): void {
        if (!session.room || !session.player) return;
        session.peer.send({ type: 'game:view', payload: session.room.view(session.player), ts: this.clock.now() });
    }

    private newCode(): string {
        for (;;) {
            let code = '';
            for (let i = 0; i < CODE_LENGTH; i++) code += Math.floor(this.random() * 10);
            if (code[0] !== '0' && !this.rooms.has(code)) return code;
        }
    }

    /** Every minute: rooms nobody has been in for `roomTtl` are closed. */
    private scheduleSweep(): void {
        if (this.sweeping) return;
        this.sweeping = this.clock.after(60_000, () => {
            this.sweeping = null;
            this.sweep();
            if (this.rooms.size || this.sessions.size) this.scheduleSweep();
        });
    }

    /** @internal also called by tests */
    sweep(): void {
        const now = this.clock.now();
        for (const [code, room] of this.rooms) {
            if (room.hasPeople) continue;
            if (now - room.lastActive < this.roomTtl) continue;
            room.dispose();
            this.rooms.delete(code);
            this.log(`- room ${code}`);
        }
    }
}
