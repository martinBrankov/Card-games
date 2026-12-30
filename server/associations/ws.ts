import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

/**
 * A minimal WebSocket (RFC 6455) server side without npm packages: handshake, text frames,
 * fragmentation, ping / pong, close, size limit. Enough for JSON game messages.
 */

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export interface SocketOptions {
    /** Largest message (bytes); bigger closes the socket with 1009. */
    maxMessage: number;
    /** Ping every this many ms; a socket that answers nothing for 2 × is closed. */
    heartbeat: number;
}

export interface Socket {
    readonly remote: string;
    /** Bytes that still wait to go out: more than a little means a slow connection. */
    readonly buffered: number;
    send(text: string): void;
    close(code?: number, reason?: string): void;
    onMessage(fn: (text: string) => void): void;
    onClose(fn: () => void): void;
}

/** Answer the HTTP upgrade; returns null (and refuses) when it is not a valid WebSocket request. */
export function acceptUpgrade(req: IncomingMessage, socket: Duplex, options: SocketOptions): Socket | null {
    const key = req.headers['sec-websocket-key'];
    if (req.headers.upgrade?.toLowerCase() !== 'websocket' || typeof key !== 'string' || req.headers['sec-websocket-version'] !== '13') {
        socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        return null;
    }
    const accept = createHash('sha1').update(key + GUID).digest('base64');
    socket.write(['HTTP/1.1 101 Switching Protocols', 'Upgrade: websocket', 'Connection: Upgrade', `Sec-WebSocket-Accept: ${accept}`, '', ''].join('\r\n'));
    return new FrameSocket(socket, String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '?'), options);
}

class FrameSocket implements Socket {
    private buffer = Buffer.alloc(0);
    private fragments: Buffer[] = [];
    private fragmentBytes = 0;
    private closed = false;
    private alive = true;
    private readonly messageHandlers: ((text: string) => void)[] = [];
    private readonly closeHandlers: (() => void)[] = [];
    private readonly beat: ReturnType<typeof setInterval>;

    constructor(
        private readonly socket: Duplex,
        readonly remote: string,
        private readonly options: SocketOptions,
    ) {
        socket.on('data', (chunk: Buffer) => this.onData(chunk));
        socket.on('close', () => this.finish());
        socket.on('error', () => this.finish());
        this.beat = setInterval(() => {
            if (!this.alive) return this.destroy();
            this.alive = false;
            this.frame(0x9, Buffer.alloc(0));
        }, options.heartbeat);
    }

    get buffered(): number {
        return this.socket.writableLength;
    }

    onMessage(fn: (text: string) => void): void {
        this.messageHandlers.push(fn);
    }

    onClose(fn: () => void): void {
        this.closeHandlers.push(fn);
    }

    send(text: string): void {
        this.frame(0x1, Buffer.from(text, 'utf8'));
    }

    close(code = 1000, reason = ''): void {
        if (this.closed) return;
        const body = Buffer.alloc(2 + Buffer.byteLength(reason));
        body.writeUInt16BE(code, 0);
        body.write(reason, 2);
        this.frame(0x8, body);
        this.socket.end();
        this.finish();
    }

    private destroy(): void {
        this.socket.destroy();
        this.finish();
    }

    private finish(): void {
        if (this.closed) return;
        this.closed = true;
        clearInterval(this.beat);
        for (const fn of this.closeHandlers) fn();
    }

    private frame(opcode: number, payload: Buffer): void {
        if (this.closed || this.socket.destroyed) return;
        const n = payload.length;
        const head = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
        head[0] = 0x80 | opcode;
        if (n < 126) head[1] = n;
        else if (n < 65536) {
            head[1] = 126;
            head.writeUInt16BE(n, 2);
        } else {
            head[1] = 127;
            head.writeBigUInt64BE(BigInt(n), 2);
        }
        this.socket.write(Buffer.concat([head, payload]));
    }

    private onData(chunk: Buffer): void {
        this.alive = true;
        this.buffer = Buffer.concat([this.buffer, chunk]);
        for (;;) {
            if (this.buffer.length < 2) return;
            const fin = (this.buffer[0] & 0x80) !== 0;
            const opcode = this.buffer[0] & 0x0f;
            const masked = (this.buffer[1] & 0x80) !== 0;
            let length = this.buffer[1] & 0x7f;
            let offset = 2;
            if (length === 126) {
                if (this.buffer.length < 4) return;
                length = this.buffer.readUInt16BE(2);
                offset = 4;
            } else if (length === 127) {
                if (this.buffer.length < 10) return;
                const big = this.buffer.readBigUInt64BE(2);
                if (big > BigInt(this.options.maxMessage)) return this.close(1009, 'Too big');
                length = Number(big);
                offset = 10;
            }
            // clients must mask (RFC 6455 §5.1)
            if (!masked) return this.close(1002, 'Unmasked frame');
            if (length > this.options.maxMessage) return this.close(1009, 'Too big');
            if (this.buffer.length < offset + 4 + length) return;
            const mask = this.buffer.subarray(offset, offset + 4);
            const payload = Buffer.from(this.buffer.subarray(offset + 4, offset + 4 + length));
            for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
            this.buffer = this.buffer.subarray(offset + 4 + length);
            this.onFrame(fin, opcode, payload);
            if (this.closed) return;
        }
    }

    private onFrame(fin: boolean, opcode: number, payload: Buffer): void {
        switch (opcode) {
            case 0x0: // continuation
            case 0x1: // text
                if (opcode === 0x1 && this.fragments.length) return this.close(1002, 'Unexpected text frame');
                this.fragmentBytes += payload.length;
                if (this.fragmentBytes > this.options.maxMessage) return this.close(1009, 'Too big');
                this.fragments.push(payload);
                if (fin) {
                    const text = Buffer.concat(this.fragments).toString('utf8');
                    this.fragments = [];
                    this.fragmentBytes = 0;
                    for (const fn of this.messageHandlers) fn(text);
                }
                return;
            case 0x2:
                return this.close(1003, 'Text only');
            case 0x8:
                return this.close(1000);
            case 0x9:
                return this.frame(0xa, payload);
            case 0xa:
                return;
            default:
                return this.close(1002, 'Bad opcode');
        }
    }
}
