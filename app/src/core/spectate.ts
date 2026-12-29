import { PLATFORM_API } from '../../../shared/siteApi';
import { setupPopup } from '../../../shared/social';
import type { AnyGame } from './game/launch';
import type { Stage } from './Stage';
import { sharePanel } from './roomShare';

/** What a game tells at its end: the link ends with it. */
const ENDS = ['gameOver','matchOver','matchEnd','over','won','lost'];
/** Here `lost` is one ball, one fish or one bet, and the game goes on. */
const LOSES_AND_GOES_ON = ['bricks','fishing','flight'];
/** After a lost connection: a new attempt this often, this many times (the server says when the link is over). */
const RETRY_MS = 2000, RETRIES = 60;

function connect() {
    return new WebSocket(PLATFORM_API.replace(/^http/,'ws') + 'watch');
}

/** A spectator loads a plain image surface. No game, account, seat, input channel or session ticket. */
export function watch(code: string) {
    const screen = document.createElement('main');
    screen.className = 'watch-screen';
    const image = new Image();
    image.alt = 'Игра на живо';
    image.hidden = true;
    const status = document.createElement('div');
    status.setAttribute('role','status');
    status.textContent = 'Свързване…';
    const exit = document.createElement('a');
    exit.href = './lobby/';
    exit.textContent = 'Към лобито';
    screen.append(image,status,exit);
    document.body.classList.remove('game-loading');
    document.body.replaceChildren(screen);
    const socket = connect();
    let last = '';
    socket.onopen = () => {
        if (!/^[a-f0-9-]{36}$/.test(code)) {
            socket.close();
            return;
        }
        socket.send(code);
        status.textContent = 'Изчакваме картина…';
    };
    socket.onmessage = ({data}) => {
        if (!(data instanceof Blob)) {
            if (data === 'paused') status.textContent = 'Играчът е встрани. Изчакваме картина…';
            return;
        }
        if (last) URL.revokeObjectURL(last);
        image.src = last = URL.createObjectURL(data.slice(0,data.size,'image/jpeg'));
        image.onload = () => { image.hidden = false; status.textContent = '● На живо'; };
    };
    socket.onclose = ({code:reason}) => {
        if (last) URL.revokeObjectURL(last);
        image.onload = null;
        image.remove();
        status.textContent = reason === 4002 ? 'Няма свободно място за зрители.' :
            reason === 1006 ? 'Връзката прекъсна. Презареди страницата.' : 'Играта приключи.';
    };
    addEventListener('pagehide',()=>socket.close(),{once:true});
}

/** One bounded, silent stream per page. Never capture the browser, HTML forms or other windows. */
export function broadcaster(stage: Stage, game: AnyGame, id: string, drawTable?: (ctx: CanvasRenderingContext2D) => void) {
    let socket: WebSocket | undefined;
    let code = '', viewers = 0, last = 0, encoding = false;
    /** The publisher's secret of this link: with it a lost connection takes the same link back. */
    let key = '', attempts = 0;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const badge = document.createElement('button');
    badge.className = 'watch-live';
    badge.title = 'Управление на споделянето';
    const frame = document.createElement('canvas');
    const ctx = frame.getContext('2d')!;
    const app = stage.app;
    function capture() {
        const ws = socket;
        if (!ws || !viewers || encoding || ws.readyState !== WebSocket.OPEN || ws.bufferedAmount || performance.now()-last < 120) return;
        last = performance.now();
        const canvas = app.canvas;
        const height = Math.min(900,Math.round(448 * canvas.height / canvas.width));
        if (frame.width !== 448 || frame.height !== height) { frame.width = 448; frame.height = height; }
        if (drawTable) drawTable(ctx);
        else ctx.drawImage(canvas,0,0,frame.width,frame.height);
        encoding = true;
        frame.toBlob(blob=>{
            encoding = false;
            if (blob && blob.size <= 160000 && ws.readyState === WebSocket.OPEN) ws.send(blob);
        },'image/jpeg',.72);
    }
    /** A phone cuts the connection while its owner sends the link from another app: back here the same link goes on. */
    function reconnect() {
        clearTimeout(retry);
        if (!code || socket || document.hidden) return;
        attempts++;
        open('resume:' + key);
    }
    function open(request: string, failed?: () => void) {
        const ws = socket = connect();
        ws.onopen = ()=>ws.send(request);
        ws.onmessage = ({data})=>{
            if (socket !== ws) return;
            if (data.startsWith('viewers:')) viewers = Number(data.slice(8));
            else {
                attempts = 0;
                if (!code) {
                    code = data;
                    document.body.append(badge);
                    // Pixi renders at -25. Read the canvas in the same frame, before WebGL clears it.
                    app.ticker.add(capture,undefined,-40);
                    document.querySelector('dialog.watch-share')?.dispatchEvent(new Event('ready'));
                }
            }
            badge.textContent = '● На живо · ' + viewers;
        };
        ws.onclose = ({code:reason})=>{
            if (socket !== ws) return;
            if (code && reason !== 4001 && reason !== 1008 && attempts < RETRIES) {
                socket = undefined;
                viewers = 0;
                badge.textContent = '● Свързване…';
                retry = setTimeout(reconnect,RETRY_MS);
                return;
            }
            const visible = !!document.querySelector<HTMLDialogElement>('dialog.watch-share')?.open;
            stop();
            if (visible) failed?.();
        };
    }
    function stop() {
        clearTimeout(retry);
        socket?.close();
        socket = undefined;
        attempts = 0;
        code = '';
        viewers = 0;
        app.ticker.remove(capture);
        badge.remove();
        document.querySelector<HTMLDialogElement>('dialog.watch-share')?.close();
    }
    function show() {
        const {dialog,button,content,note} = setupPopup('Сподели за гледане','НА ЖИВО');
        dialog.classList.add('watch-share');
        const ready = () => {
            content.replaceChildren(sharePanel(id,code,true),button('Спри споделянето',stop),button('Към играта',()=>dialog.close()));
        };
        if (code) return ready();
        dialog.addEventListener('ready',()=>{ note.textContent = ''; ready(); });
        const publish = button('Започни споделяне',()=>{
            publish.disabled = true;
            content.replaceChildren(button('Отказ',stop));
            note.textContent = 'Свързване…';
            key = crypto.randomUUID();
            open('publish:' + key,()=>{
                const error = setupPopup('Връзката прекъсна');
                error.content.append(error.button('Затвори',()=>error.dialog.close()));
            });
        },true);
        note.textContent = 'Всеки с линка ще вижда играта от твоята гледна точка, включително картите ти.';
        content.append(publish,button('Назад',()=>dialog.close()));
        dialog.onclose = () => { dialog.remove(); if (!code && socket) stop(); };
    }
    badge.onclick = show;
    addEventListener('pagehide',stop);
    document.addEventListener('visibilitychange',reconnect);
    game.commands.signals$.subscribe(({type})=>{ if (type === 'restart' || type === 'leave') stop(); });
    game.output.signals$.subscribe({
        next: ({type})=>{
            if (ENDS.includes(type) && !(type === 'lost' && LOSES_AND_GOES_ON.includes(id))) stop();
        },
        complete:stop,
    });
    return show;
}
