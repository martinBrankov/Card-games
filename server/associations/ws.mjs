/**
 * A tiny RFC 6455 WebSocket server layer (text frames only) on top of node:http, so that the
 * server needs no npm packages. `accept(server, onConnection)` upgrades requests; every
 * connection is `{ send(text), close(code, reason), onMessage, onClose }`.
 */
import { createHash } from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME = 16 * 1024;

function frame(opcode, payload) {
    const body = Buffer.from(payload);
    const n = body.length;
    const head = n < 126 ? Buffer.from([0x80 | opcode, n]) : n < 65536 ? Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]) : null;
    if (!head) throw new Error('frame too large');
    return Buffer.concat([head, body]);
}

/** Parses client frames (always masked) from a stream of chunks. */
class FrameReader {
    constructor(onText, onControl) {
        this.buf = Buffer.alloc(0);
        this.parts = [];
        this.onText = onText;
        this.onControl = onControl;
    }
    push(chunk) {
        this.buf = Buffer.concat([this.buf, chunk]);
        for (;;) {
            if (this.buf.length < 2) return true;
            const b0 = this.buf[0], b1 = this.buf[1];
            const fin = (b0 & 0x80) !== 0, opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
            let len = b1 & 0x7f, off = 2;
            if (!masked) return false; // protocol error
            if (len === 126) { if (this.buf.length < 4) return true; len = this.buf.readUInt16BE(2); off = 4; }
            else if (len === 127) return false; // 64-bit lengths are never legitimate here
            if (len > MAX_FRAME) return false;
            if (this.buf.length < off + 4 + len) return true;
            const mask = this.buf.subarray(off, off + 4);
            const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
            for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
            this.buf = this.buf.subarray(off + 4 + len);
            if (opcode >= 8) { if (!this.onControl(opcode, data)) return false; continue; }
            this.parts.push(data);
            if (this.parts.reduce((s, p) => s + p.length, 0) > MAX_FRAME) return false;
            if (fin) { const text = Buffer.concat(this.parts).toString('utf8'); this.parts = []; this.onText(text); }
        }
    }
}

export function accept(server, { onConnection, verifyOrigin = () => true }) {
    server.on('upgrade', (req, socket) => {
        const key = req.headers['sec-websocket-key'];
        if (req.headers.upgrade?.toLowerCase() !== 'websocket' || typeof key !== 'string' || !verifyOrigin(req.headers.origin)) {
            socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
            return;
        }
        const accept = createHash('sha1').update(key + GUID).digest('base64');
        socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
        socket.setNoDelay(true);
        let closed = false;
        const conn = {
            onMessage: () => {}, onClose: () => {},
            send(text) { if (!closed && socket.writable) socket.write(frame(1, text)); },
            close(code = 1000, reason = '') {
                if (closed) return;
                const r = Buffer.from(reason).subarray(0, 100);
                const body = Buffer.concat([Buffer.from([code >> 8, code & 255]), r]);
                socket.write(frame(8, body));
                socket.end();
            },
        };
        const finish = () => { if (!closed) { closed = true; conn.onClose(); } };
        const reader = new FrameReader(
            (text) => conn.onMessage(text),
            (opcode, data) => {
                if (opcode === 8) { conn.close(1000); return true; }
                if (opcode === 9) socket.write(frame(10, data));
                return true;
            },
        );
        socket.on('data', (chunk) => { if (!reader.push(chunk)) { conn.close(1002, 'protocol error'); socket.destroy(); } });
        socket.on('close', finish);
        socket.on('error', finish);
        onConnection(conn, req);
    });
}
