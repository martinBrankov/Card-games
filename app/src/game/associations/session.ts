import { BehaviorSubject, Subject, type Observable } from 'rxjs';
import * as E from './engine';
import type { RoomView } from './engine';

/** State of the link to the server, as the game shows it. */
export type SessionLink = 'connecting' | 'open' | 'reconnecting' | 'lost';

export type SessionResult = { ok: true } | { ok: false; error: string };

/** What `restore()` found after a page reload. */
export type Restored = { status: 'none' } | { status: 'restored' } | { status: 'lost'; reason: string };

/**
 * Where the game's room lives. The game only talks to this interface:
 * `LocalSession` (below) runs the engine in the browser with two bots, core's `NetworkSession` talks to the
 * authoritative WebSocket server. Every change arrives as a full `RoomView` for this player.
 */
export interface AssociationsSession {
    readonly kind: 'local' | 'online';
    readonly view$: Observable<RoomView>;
    readonly link$: Observable<SessionLink>;
    /** The seat cannot be kept (token lost, room expired): the reason for the player. */
    readonly lost$: Observable<string>;
    /** Tries to return to a room after a reload (saved session token). */
    restore(): Promise<Restored>;
    create(name: string): Promise<SessionResult & { code?: string }>;
    join(code: string, name: string): Promise<SessionResult & { code?: string }>;
    start(): Promise<SessionResult>;
    submitHints(round: number, cards: number[], hints: string[]): Promise<SessionResult>;
    submitAnswer(round: number, cards: number[]): Promise<SessionResult>;
    leave(): void;
    destroy(): void;
}

const BOT_NAMES = ['Мира', 'Иво', 'Дара', 'Ясен', 'Ния'];
const BOT_HINTS: [string, string][] = [
    ['тиха нощ', 'отворен път'],
    ['златна нишка', 'далечен звън'],
    ['сън наяве', 'последен лъч'],
    ['пътят към дома', 'тайна врата'],
];

/** An offline room for one player and bots (the demo, the design tool and the checks). Uses the same engine as the server. */
export class LocalSession implements AssociationsSession {
    readonly kind = 'local' as const;
    private readonly views = new Subject<RoomView>();
    private readonly links = new BehaviorSubject<SessionLink>('open');
    private readonly lostSubject = new Subject<string>();
    readonly view$ = this.views.asObservable();
    readonly link$ = this.links.asObservable();
    readonly lost$ = this.lostSubject.asObservable();

    private room: E.Room | null = null;
    private timer: ReturnType<typeof setInterval> | null = null;
    private lastRevision = -1;
    private readonly botAt = new Map<string, number>();

    constructor(
        private readonly options: { bots?: number; now?: () => number; random?: () => number; botDelay?: [number, number] } = {},
    ) {}

    private now(): number {
        return (this.options.now ?? Date.now)();
    }

    async restore(): Promise<Restored> {
        return { status: 'none' };
    }

    async create(name: string) {
        const made = E.createRoom('DEMO42', name, 'me', this.options.random ?? Math.random);
        if (!made.ok) return made;
        this.room = made.room;
        const bots = this.options.bots ?? 2;
        for (let i = 0; i < bots; i++) E.join(made.room, BOT_NAMES[i], `bot${i}`);
        this.timer = setInterval(() => this.step(), 400);
        this.publish(true);
        return { ok: true as const, code: made.room.code };
    }

    async join(code: string, name: string) {
        return code.toUpperCase() === this.room?.code ? this.create(name) : { ok: false as const, error: E.ERRORS.notFound };
    }

    private act(run: (room: E.Room) => SessionResult): SessionResult {
        if (!this.room) return { ok: false, error: E.ERRORS.notFound };
        const result = run(this.room);
        this.publish(false);
        return result;
    }

    async start() {
        return this.act((room) => E.start(room, 'p1', this.now()));
    }

    async submitHints(round: number, cards: number[], hints: string[]) {
        return this.act((room) => E.submitHints(room, 'p1', round, cards, hints, this.now()));
    }

    async submitAnswer(round: number, cards: number[]) {
        return this.act((room) => E.submitAnswer(room, 'p1', round, cards, this.now()));
    }

    leave(): void {
        this.destroy();
    }

    destroy(): void {
        if (this.timer) clearInterval(this.timer);
        this.timer = null;
        this.room = null;
        this.lastRevision = -1;
        this.botAt.clear();
    }

    private publish(force: boolean): void {
        const room = this.room;
        if (!room) return;
        const view = E.viewFor(room, 'p1', this.now());
        if (force || view.revision !== this.lastRevision) {
            this.lastRevision = view.revision;
            this.views.next(view);
        }
    }

    /** Every 400 ms: deadlines, then the bots (each waits a little, like a person). */
    private step(): void {
        const room = this.room;
        if (!room) return;
        const now = this.now();
        E.tick(room, now);
        const [min, max] = this.options.botDelay ?? [1200, 4000];
        const random = this.options.random ?? Math.random;
        const due = (id: string, phase: string) => {
            const key = `${room.round}:${phase}:${id}`;
            if (!this.botAt.has(key)) this.botAt.set(key, now + min + random() * (max - min));
            return now >= (this.botAt.get(key) as number);
        };
        const leader = E.leaderOf(room);
        if (room.phase === 'hints' && leader && leader !== 'p1' && due(leader, 'hints')) {
            const pick = E.shuffled(room.table, random);
            const words = BOT_HINTS[Math.floor(random() * BOT_HINTS.length)];
            E.submitHints(room, leader, room.round, [pick[0], pick[1]], words, now);
        } else if (room.phase === 'guess') {
            for (const bot of E.guessers(room)) {
                if (bot.id === 'p1' || room.answers[bot.id] || !due(bot.id, 'guess')) continue;
                const rest = E.shuffled(room.table, random);
                const target = room.target as E.Pair;
                const first = random() < 0.4 ? target[0] : rest[0];
                const second = random() < 0.4 && target[1] !== first ? target[1] : (rest.find((c) => c !== first && c !== target[1]) ?? rest[1]);
                E.submitAnswer(room, bot.id, room.round, [first, second === first ? rest.find((c) => c !== first) as number : second], now);
            }
        }
        this.publish(false);
    }
}
