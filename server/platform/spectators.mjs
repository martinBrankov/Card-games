// One publisher socket at a time owns each feed. No recording, game credentials, player input or persistent links.
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { addressOf, limiter } from './guests.mjs';

/** Open connections of one address: a whole table of phones behind one Wi-Fi fits, one computer cannot take them all. */
const PER_ADDRESS = 40;
/** A phone cuts the connection when its owner goes to another app to send the link: the feed waits this long for them. */
const AWAY_MS = 180000;
/** `publish:<key>` and `resume:<key>`: the publisher's own secret, never a part of the link. */
const REQUEST = /^(publish|resume):([a-f0-9-]{36})$/;

export function spectators(server, origins, port, { away = AWAY_MS, beatMs = 15000 } = {}) {
    const sockets = new WebSocketServer({noServer:true, maxPayload:160000, perMessageDeflate:false});
    const feeds = new Map(); // by the code in the link
    const owned = new Map(); // by the publisher's key
    const open = new Map(); // connections by address
    const admit = limiter(90,60000);

    function end(feed) {
        feeds.delete(feed.code);
        if (feed.key) owned.delete(feed.key);
        for (const viewer of feed.viewers) viewer.close(4001,'ended');
    }

    function count(feed) {
        if (feed.ws?.readyState === WebSocket.OPEN) feed.ws.send('viewers:'+feed.viewers.size);
    }

    /** `ws` sends the pictures of `feed` from now on. */
    function publish(ws, feed) {
        const before = feed.ws;
        feed.ws = ws;
        feed.lastFrame = Date.now()-75;
        before?.terminate();
        ws.send(feed.code);
        if (feed.viewers.size) count(feed);
        ws.on('message',(frame,isBinary)=>{
            if (!isBinary || frame[0] !== 255 || frame[1] !== 216 || frame[2] !== 255) return ws.close(1008);
            if (feed.ws !== ws || Date.now()-feed.lastFrame < 75) return;
            feed.lastFrame = Date.now();
            for (const viewer of feed.viewers) {
                if (viewer.readyState === WebSocket.OPEN && !viewer.bufferedAmount) viewer.send(frame);
            }
        });
        ws.once('close',reason=>{
            if (feed.ws !== ws) return; // another connection of the same publisher took over
            // „Спри“ closes properly and ends the link; a lost connection (1006) may come back.
            if (!feed.key || reason !== 1006) return end(feed);
            feed.ws = null;
            feed.until = Date.now()+away;
            for (const viewer of feed.viewers) if (viewer.readyState === WebSocket.OPEN) viewer.send('paused');
        });
    }

    function view(ws, feed) {
        if (!feed) return ws.close(4001,'ended');
        if (feed.viewers.size >= 24) return ws.close(4002,'full');
        if (!feed.viewers.size) feed.lastFrame = Date.now()-75;
        feed.viewers.add(ws);
        if (!feed.ws) ws.send('paused');
        count(feed);
        ws.on('message',()=>ws.close(1008));
        ws.once('close',()=>{ feed.viewers.delete(ws); count(feed); });
    }

    server.on('upgrade',(req,socket,head)=>{
        const from = addressOf(req);
        if (req.url !== '/v1/watch' || req.headers.host !== '127.0.0.1:'+port ||
            !origins.includes(req.headers.origin) || sockets.clients.size >= 512 ||
            (open.get(from) ?? 0) >= PER_ADDRESS) return socket.destroy();
        try { admit(req); } catch { return socket.destroy(); }
        sockets.handleUpgrade(req,socket,head,ws=>{
            open.set(from,(open.get(from) ?? 0)+1);
            ws.once('close',()=>{
                const left = open.get(from)-1;
                if (left) open.set(from,left);
                else open.delete(from);
            });
            ws.on('error',()=>ws.terminate());
            const hello = setTimeout(()=>ws.terminate(),8000);
            ws.once('close',()=>clearTimeout(hello));
            ws.once('message',(data,binary)=>{
                clearTimeout(hello);
                if (binary) return ws.close(1008);
                const request = data.toString();
                const [,action,key] = REQUEST.exec(request) ?? [];
                if (action === 'resume') {
                    const feed = owned.get(key);
                    return feed ? publish(ws,feed) : ws.close(4001,'ended');
                }
                if (action ? owned.has(key) : request !== 'publish') return action ? ws.close(1008) : view(ws,feeds.get(request));
                const feed = {code:randomUUID(),key,viewers:new Set(),ws:null,lastFrame:0,until:0};
                feeds.set(feed.code,feed);
                if (key) owned.set(key,feed);
                publish(ws,feed);
            });
            ws.alive = true;
            ws.on('pong',()=>{ ws.alive = true; });
        });
    });
    const beat = setInterval(()=>{
        // A sleeping publisher can still answer WebSocket pings while the game no longer renders.
        for (const feed of [...feeds.values()]) {
            if (!feed.ws) { if (Date.now() > feed.until) end(feed); }
            else if (feed.viewers.size && Date.now()-feed.lastFrame > 60000) feed.ws.terminate();
        }
        for (const ws of sockets.clients) {
            if (!ws.alive) ws.terminate();
            else { ws.alive = false; ws.ping(); }
        }
    },beatMs);
    beat.unref();
    server.once('close',()=>clearInterval(beat));
}
