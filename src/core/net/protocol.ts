/**
 * Wire protocol shared by the client and the (future) backend.
 *
 * Every frame is one JSON object:
 *
 *   client → server   { type: "join", payload: {...}, id: "c7", ts }          (request, expects reply)
 *   client → server   { type: "move", payload: {...}, ts }                    (fire-and-forget)
 *   server → client   { type: "join", payload: {...}, replyTo: "c7", ts }     (reply to a request)
 *   server → client   { type: "join", error: "Room full", replyTo: "c7", ts } (failed reply)
 *   server → client   { type: "turn", payload: {...}, ts }                    (push / broadcast)
 */
export interface Message<T = unknown> {
    /** Message kind, e.g. "ping", "room:join", "game:move". */
    type: string;
    payload?: T;
    /** Set by the client on requests that expect a reply. */
    id?: string;
    /** Set by the server on replies; equals the request `id`. */
    replyTo?: string;
    /** Set by the server when a request failed. */
    error?: string;
    /** Sender timestamp, ms since epoch. */
    ts: number;
}

export type ConnectionState =
    | 'idle' // never connected
    | 'connecting' // first connection attempt in progress
    | 'open' // connected, messages flow
    | 'reconnecting' // lost the connection, retrying
    | 'closed'; // closed on purpose or gave up retrying

export function encode(msg: Message): string {
    return JSON.stringify(msg);
}

/** Parse an incoming frame. Returns null for anything that is not a valid Message. */
export function decode(raw: string): Message | null {
    let data: unknown;
    try {
        data = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!data || typeof data !== 'object') return null;
    const msg = data as Partial<Message>;
    if (typeof msg.type !== 'string' || msg.type.length === 0) return null;
    if (typeof msg.ts !== 'number') msg.ts = Date.now();
    return msg as Message;
}

// ---------------------------------------------------------------- game messages

/** A game room as listed in the lobby. */
export interface Room {
    code: string;
    name: string;
    game: string;
    players: number;
    maxPlayers: number;
}

export interface ChatMessage {
    from: string;
    text: string;
    ts: number;
}
