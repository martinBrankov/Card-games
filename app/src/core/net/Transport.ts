import { SignalBus } from '../../elements';
import type { Message } from './protocol';

export interface CloseInfo {
    code: number;
    reason: string;
    /** false when the connection was lost (network drop, server crash...). */
    wasClean: boolean;
}

export type TransportEvents = {
    open: void;
    close: CloseInfo;
    message: Message;
    error: Error;
};

/**
 * One physical connection. A transport does NOT reconnect by itself –
 * {@link NetworkClient} decides when to call `connect()` again.
 *
 * Implementations: {@link WebSocketTransport} (real) and {@link MockTransport} (in-memory fake server).
 */
export abstract class Transport {
    /** open / close / message / error */
    readonly events = new SignalBus<TransportEvents>();

    abstract readonly kind: 'websocket' | 'mock';
    abstract readonly isOpen: boolean;
    /** Open the connection. Emits `open` on success, `close` on failure. */
    abstract connect(): void;
    /** Send a message. Throws if the transport is not open. */
    abstract send(msg: Message): void;
    /** Close on purpose. Emits `close` with wasClean = true. */
    abstract close(code?: number, reason?: string): void;
    /** Lose the connection as a network failure would (unclean close, the client reconnects). */
    abstract drop(): void;
}
