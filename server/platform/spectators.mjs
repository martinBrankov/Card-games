// One publisher socket owns each feed. No recording, game credentials, player input or persistent links.
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { limiter } from './guests.mjs';

export function spectators(server, origins, port) {
    const sockets = new WebSocketServer({noServer:true, maxPayload:160000, perMessageDeflate:false});
    const feeds = new Map();
    const admit = limiter(90,60000);
    server.on('upgrade',(req,socket,head)=>{
        if (req.url !== '/v1/watch' || req.headers.host !== '127.0.0.1:'+port ||
            !origins.includes(req.headers.origin) || sockets.clients.size >= 512) return socket.destroy();
        try { admit(req); } catch { return socket.destroy(); }
        sockets.handleUpgrade(req,socket,head,ws=>{
            ws.on('error',()=>ws.terminate());
            const hello = setTimeout(()=>ws.terminate(),8000);
            ws.once('close',()=>clearTimeout(hello));
            ws.once('message',(data,binary)=>{
                clearTimeout(hello);
                if (binary) return ws.close(1008);
                const request = data.toString();
                if (request === 'publish') {
                    const code = randomUUID();
                    const viewers = new Set();
                    const feed = {viewers,ws,lastFrame:0};
                    feeds.set(code,feed);
                    ws.send(code);
                    ws.on('message',(frame,isBinary)=>{
                        if (!isBinary || frame[0] !== 255 || frame[1] !== 216 || frame[2] !== 255) return ws.close(1008);
                        if (Date.now()-feed.lastFrame < 75) return;
                        feed.lastFrame = Date.now();
                        for (const viewer of viewers) {
                            if (viewer.readyState === WebSocket.OPEN && !viewer.bufferedAmount) viewer.send(frame);
                        }
                    });
                    ws.once('close',()=>{
                        feeds.delete(code);
                        for (const viewer of viewers) viewer.close(4001,'ended');
                    });
                    return;
                }
                const feed = feeds.get(request);
                if (!feed || feed.ws.readyState !== WebSocket.OPEN) return ws.close(4001,'ended');
                if (feed.viewers.size >= 24) return ws.close(4002,'full');
                if (!feed.viewers.size) feed.lastFrame = Date.now()-75;
                feed.viewers.add(ws);
                const count = ()=>{
                    if (feed.ws.readyState === WebSocket.OPEN) feed.ws.send('viewers:'+feed.viewers.size);
                };
                count();
                ws.on('message',()=>ws.close(1008));
                ws.once('close',()=>{ feed.viewers.delete(ws); count(); });
            });
            ws.alive = true;
            ws.on('pong',()=>{ ws.alive = true; });
        });
    });
    const beat = setInterval(()=>{
        // A sleeping publisher can still answer WebSocket pings while the game no longer renders.
        for (const feed of feeds.values()) {
            if (feed.viewers.size && Date.now()-feed.lastFrame > 60000) feed.ws.terminate();
        }
        for (const ws of sockets.clients) {
            if (!ws.alive) ws.terminate();
            else { ws.alive = false; ws.ping(); }
        }
    },15000);
    beat.unref();
    server.once('close',()=>clearInterval(beat));
}
