import { BehaviorSubject, Subject } from 'rxjs';
import type { AssociationsSession, Restored, SessionLink, SessionResult } from '../../game/associations/session';
import type { RoomView } from '../../game/associations/engine';
import { NetworkClient, RequestError } from './NetworkClient';
import { resolveSocketUrl } from './WebSocketTransport';

const TOKEN_KEY = 'associations.token';
const ROOM_KEY = 'associations.room';

/** Where the seat survives a reload: the session token and the room code (sessionStorage, so two tabs are two players). */
function storage(): Storage | null {
    try {
        return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    } catch {
        return null;
    }
}

function newToken(): string {
    const c = globalThis.crypto;
    if (c?.randomUUID) return c.randomUUID();
    return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join('');
}

/**
 * „Съзвучия“ on the real server (`server/associations`): every request is validated there, the views come back
 * per player. After a lost connection the client reconnects by itself and this class resumes the seat with the
 * session token (the server replies with the last confirmed state and the time left). A lost token or an expired
 * room is reported on `lost$` with the reason.
 */
export class NetworkSession implements AssociationsSession {
    readonly kind = 'online' as const;
    private readonly views = new Subject<RoomView>();
    private readonly links = new BehaviorSubject<SessionLink>('connecting');
    private readonly lostSubject = new Subject<string>();
    readonly view$ = this.views.asObservable();
    readonly link$ = this.links.asObservable();
    readonly lost$ = this.lostSubject.asObservable();

    private client: NetworkClient | null = null;
    /** Why the address cannot be used (checked once, shown to the player on the first request). */
    private invalid: string | null = null;
    private readonly token: string;
    private room: string | null;
    private wasOpen = false;

    constructor(url: string, private readonly saved: Storage | null = storage()) {
        this.token = saved?.getItem(TOKEN_KEY) ?? newToken();
        saved?.setItem(TOKEN_KEY, this.token);
        this.room = saved?.getItem(ROOM_KEY) ?? null;
        try {
            this.client = new NetworkClient({ url: resolveSocketUrl(url) });
            this.client.messages<RoomView>('assoc:view').subscribe((view) => this.views.next(view));
            this.client.events.on('state').subscribe((state) => this.onState(state));
        } catch (error) {
            this.invalid = error instanceof Error ? error.message : String(error);
            this.links.next('lost');
        }
    }

    private get net(): NetworkClient {
        if (!this.client) throw new RequestError(this.invalid ?? 'Няма връзка със сървъра.', 'connect', 'disconnected');
        return this.client;
    }

    private onState(state: string): void {
        if (state === 'open') {
            // Back after a drop: take the seat again (the first connection is resumed by `restore()`).
            if (this.wasOpen && this.room) void this.resume();
            this.wasOpen = true;
            this.links.next('open');
        } else if (state === 'reconnecting') this.links.next('reconnecting');
        else if (state === 'connecting') this.links.next('connecting');
        else if (state === 'closed') this.links.next('lost');
    }

    private async ensureOpen(): Promise<void> {
        if (!this.net.isOpen) await this.net.connect();
    }

    private remember(code: string | null): void {
        this.room = code;
        if (code) this.saved?.setItem(ROOM_KEY, code);
        else this.saved?.removeItem(ROOM_KEY);
    }

    private async resume(): Promise<Restored> {
        if (!this.room) return { status: 'none' };
        try {
            await this.net.request('assoc:resume', { code: this.room, token: this.token });
            return { status: 'restored' };
        } catch (error) {
            const reason = error instanceof RequestError && error.code === 'server' ? error.message : 'Няма връзка със сървъра.';
            if (error instanceof RequestError && error.code === 'server') {
                this.remember(null);
                this.lostSubject.next(reason);
            }
            return { status: 'lost', reason };
        }
    }

    async restore(): Promise<Restored> {
        if (!this.room) {
            void this.ensureOpen().catch(() => undefined);
            return { status: 'none' };
        }
        try {
            await this.ensureOpen();
        } catch {
            return { status: 'lost', reason: this.invalid ?? 'Няма връзка със сървъра.' };
        }
        const result = await this.resume();
        return result;
    }

    private async call(type: string, payload?: object): Promise<SessionResult & { code?: string }> {
        try {
            await this.ensureOpen();
            const reply = await this.net.request<{ code?: string } | undefined>(type, payload);
            return { ok: true, code: reply?.code };
        } catch (error) {
            if (error instanceof RequestError && error.code === 'server') return { ok: false, error: error.message };
            return { ok: false, error: this.invalid ?? 'Няма връзка със сървъра.' };
        }
    }

    async create(name: string) {
        const result = await this.call('assoc:create', { name, token: this.token });
        if (result.ok && result.code) this.remember(result.code);
        return result;
    }

    async join(code: string, name: string) {
        const result = await this.call('assoc:join', { code, name, token: this.token });
        if (result.ok) this.remember(code.toUpperCase());
        return result;
    }

    start() {
        return this.call('assoc:start');
    }

    submitHints(round: number, cards: number[], hints: string[]) {
        return this.call('assoc:hints', { round, cards, hints });
    }

    submitAnswer(round: number, cards: number[]) {
        return this.call('assoc:answer', { round, cards });
    }

    leave(): void {
        this.remember(null);
        if (this.client?.isOpen) this.client.send('assoc:leave');
        this.client?.disconnect();
    }

    destroy(): void {
        this.client?.destroy();
    }
}
