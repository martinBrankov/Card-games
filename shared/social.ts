import { PLATFORM_API } from './siteApi';
import { supabaseAccessToken } from './supabaseAuth';

interface Person { id: string; name: string; seen: number; known?: boolean }
interface Invitation { id: string; name: string; game: string; variant: string }
interface State {
    friends: Person[];
    requests: Person[];
    invites: Invitation[];
    inGame: boolean;
    now: number;
    available?: boolean;
}
interface Room {
    /** `min`: with so many the host may start; an older server does not say it. */
    manual: boolean; started: boolean; seats: number; min?: number; bots: number;
    roster: {name:string; guest:number}[];
    members: { player: string; status: string }[]; here: number }
const messages: Record<number,string> = {
    401: 'Влез отново в профила си.', 403: 'Тази възможност не е достъпна.',
    410: 'Играта приключи.', 404: 'Играчът не е намерен.', 409: 'Мястото е заето или поканата вече е обработена.',
    429: 'Твърде много опити. Опитай пак след малко.',
};

/** A refusal of the server (`status`) or no connection (0). */
export class SocialError extends Error {
    constructor(readonly status: number) { super(messages[status] || 'Няма връзка. Опитай пак.'); }
}
const statusOf = (e: unknown) => e instanceof SocialError ? e.status : 0;
/** The last token: a page that closes has no time to ask for one. */
let lastToken = '';

/** Tells the server while the page closes. */
function beacon(action: string, room: string, guest = false) {
    if (guest) {
        void fetch(PLATFORM_API + 'guest', {
            method:'POST', keepalive:true, headers:{'content-type':'application/json'},
            body:JSON.stringify({action,room,guest:guestKey()}),
        }).catch(()=>{});
        return;
    }
    if (lastToken) void fetch(PLATFORM_API + 'social', {
        method: 'POST', keepalive: true, headers: { authorization: 'Bearer ' + lastToken, 'content-type': 'application/json' },
        body: JSON.stringify({ action, room }),
    }).catch(() => {});
}

async function ask<T>(path: string, body: object, token?: string): Promise<T> {
    const response = await fetch(PLATFORM_API + path, {
        method: 'POST', headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), 'content-type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(12000),
    }).catch(() => { throw new SocialError(0); });
    if (!response.ok) throw new SocialError(response.status);
    return response.json();
}

export async function api<T = State>(action: string, data: object = {}): Promise<T> {
    const token = await supabaseAccessToken();
    if (!token) throw new SocialError(401);
    lastToken = token;
    return ask<T>(action === 'play' ? 'play' : 'social', { action, ...data }, token);
}

const GUEST = 'gamuko.guest';
let guestSecret = '';
/** The secret of this browser's guest: the server makes the guest's id and name („Гост_1234“) from it. */
function guestKey(): string {
    try { guestSecret ||= localStorage.getItem(GUEST) ?? ''; } catch { /* storage is off: a guest of this page */ }
    if (!/^[a-f0-9]{64}$/.test(guestSecret)) {
        guestSecret = [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2,'0')).join('');
        try { localStorage.setItem(GUEST,guestSecret); } catch { /* as above */ }
    }
    return guestSecret;
}

/** Whether `game` can be played online now, by the signed-in player or by a guest. */
export async function onlineAvailable(game: string, guest: boolean): Promise<boolean> {
    if (!guest) return !!(await api('sync',{game,playing:true})).available;
    return !!(await ask<{ available?: boolean }>('guest',{action:'check',game,guest:guestKey()})).available;
}

/** Opens the online game: a public table, or the private table `room`. */
export async function enter(game: string, variant?: string, room?: string, guest = false) {
    const { url } = guest ? await ask<{ url: string }>('guest',{action:room ? 'privatePlay' : 'play',game,variant,room,guest:guestKey()})
        : await api<{ url: string }>('play', { game, variant, room });
    if (!url.startsWith('https://')) throw Error('Невалиден адрес на играта.');
    location.assign(url);
}

function label(tag: string, text: string) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
}

/** Makes buttons that wait for their work and tell its error in `note`. */
export function workButton(note: HTMLElement) {
    return (text: string, work: () => unknown, gold = false) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = text;
        if (gold) btn.className = 'gold';
        btn.onclick = async () => {
            btn.disabled = true;
            note.textContent = '';
            try { await work(); }
            catch (e) { note.textContent = (e as Error).message; }
            finally { btn.disabled = false; }
        };
        return btn;
    };
}

export function popup(title: string) {
    if (!document.getElementById('social-style')) {
        const style = document.createElement('style');
        style.id = 'social-style';
        style.textContent = `
        dialog.social{box-sizing:border-box;margin:auto;width:min(380px,92vw);max-height:88dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y;
          background:linear-gradient(#25252f,#0e0e14);border:1.5px solid #eac57b;border-radius:24px;padding:22px;color:#fff9ed;font:16px/1.35 system-ui;text-align:center;box-shadow:0 12px 50px #0009}
        dialog.social::backdrop{background:#09071291;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
        .social h2{color:#fff4db;font:bold 25px Georgia,serif;margin:0 0 16px}
        .social h2:before{content:'— ♠ —';display:block;color:#ffda8c;font:22px Georgia;margin-bottom:8px}
        .social p{margin:8px 0;color:#ffdfab}.social p:empty{display:none}
        .social button,.social input[type=search]{box-sizing:border-box;width:100%;margin:5px 0;padding:12px;border:1px solid #dbb878;border-radius:24px;background:#17171d;color:inherit;font:600 16px system-ui;cursor:pointer}
        .social button.gold{background:linear-gradient(#ffdf96,#edb65f);color:#281b0c}
        .social button{-webkit-tap-highlight-color:transparent;touch-action:manipulation;user-select:none;-webkit-user-select:none}
        .social button:focus{outline:none}.social button:focus-visible{outline:2px solid #fff;outline-offset:2px}
        @media(hover:hover){.social button:hover:not(:disabled){filter:brightness(1.1);transform:translateY(-1px)}}
        .social button:active:not(:disabled){filter:brightness(.8);transform:translateY(2px)}
        .social button:disabled{opacity:.62}.social section{margin:8px 0;padding:10px 0;border-top:1px solid #ffffff25;word-break:break-word}
        .social small{display:block;color:#e3c88e}.social input[type=checkbox]{accent-color:#e4b85e;width:18px;height:18px}
        .social label{display:flex;align-items:center;text-align:left;gap:8px;margin:12px 0}
        `;
        document.head.append(style);
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'social';
    dialog.setAttribute('aria-label', title);
    const content = document.createElement('article');
    const note = label('p','');
    note.setAttribute('role','status');
    dialog.append(label('h2',title), content, note);
    dialog.onkeydown = e => e.stopPropagation();
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    return { dialog, content, button: workButton(note), note };
}

export function presence(seen: number, now: number) {
    const minutes = Math.floor((now - seen) / 60000);
    if (now - seen < 35000) return '🟢 На линия';
    if (minutes < 1) return 'Последно преди секунди';
    return 'Последно преди ' + (minutes < 60 ? minutes + ' мин.' : minutes < 1440 ? Math.floor(minutes/60) + ' ч.' : Math.floor(minutes/1440) + ' д.');
}

function person(p: Person, now?: number) {
    const row = label('section',p.name);
    if (now) row.append(label('small',presence(p.seen,now)));
    return row;
}

/** Invitations may also come while the player is in a game. */
export async function saveInvitesInGame(on: boolean): Promise<void> {
    await api('settings',{inGame:on});
}

/** Search, requests and the list of friends, kept fresh until `stop`: for the profile page and the window at a table. */
export function friendsPanel(button: ReturnType<typeof workButton>, note: HTMLElement) {
    const element = document.createElement('article');
    let stopped = false;
    const search = document.createElement('input');
    search.type = 'search';
    search.placeholder = 'Име на играч';
    search.maxLength = 48;
    const results = document.createElement('article');
    const list = document.createElement('article');
    const find = button('Търси',async () => {
        if (search.value.trim().length < 2) throw Error('Въведи поне два знака.');
        const people = await api<Person[]>('search',{query:search.value});
        results.replaceChildren();
        if (!people.length) results.append(label('p','Няма намерени играчи.'));
        for (const p of people) {
            const row = person(p);
            if (!p.known) row.append(button('Предложи приятелство',async () => {
                await api('request',{player:p.id});
                row.replaceChildren(label('small','Изпратена покана до ' + p.name));
            }));
            else row.append(label('small','Приятел или изпратена покана'));
            results.append(row);
        }
    },true);
    search.onkeydown = e => { if (e.key === 'Enter') find.click(); };
    search.setAttribute('aria-label',search.placeholder);
    element.append(search,find,results,list);
    const refresh = async () => {
        const state = await api('sync');
        if (stopped) return;
        list.replaceChildren();
        for (const p of state.requests) {
            const row = person(p);
            const answer = async (action: string) => { await api(action,{player:p.id}); await refresh(); };
            row.append(label('small','Иска да сте приятели'),button('Приеми',()=>answer('accept'),true),button('Откажи',()=>answer('decline')));
            list.append(row);
        }
        list.append(label('p','Приятели · ' + state.friends.length));
        for (const p of state.friends) list.append(person(p,state.now));
    };
    const load = () => refresh().catch(e => note.textContent = e.message);
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); },12000);
    return { element, stop: () => { stopped = true; clearInterval(timer); } };
}

/** The friends in a window over a table. */
export function friendsMenu(invitation?: HTMLElement) {
    const { dialog, content, button, note } = setupPopup('Приятели','ЛИЧНА МАСА');
    const panel = friendsPanel(button,note);
    if (invitation) content.append(invitation);
    content.append(panel.element,button('Назад',()=>dialog.close()));
    dialog.addEventListener('close',panel.stop);
    return dialog;
}

export function setupPopup(title: string, caption = 'ОПЦИИ') {
    const view = popup(title);
    const panel = document.createElement('div');
    panel.className = 'setup-panel';
    view.dialog.querySelector('h2')!.dataset.caption = caption;
    view.dialog.classList.add('game-setup');
    panel.append(...Array.from(view.dialog.children));
    view.dialog.append(panel);
    return view;
}

export async function privateTable(game: string, name: string, seats: number, variant?: string,
    share?: (game: string, code: string) => HTMLElement) {
    const { room, code } = await api<{room:string;code?:string}>('create',{game,variant,manual:true});
    const { dialog, content, button, note } = setupPopup(name, 'ЛИЧНА МАСА');
    dialog.classList.add('private-table');
    const people = document.createElement('article');
    const count = label('p','');
    count.setAttribute('aria-live','polite');
    const hint = label('p','');
    const roster = document.createElement('div');
    roster.className = 'room-roster';
    let leaving = false, started = false, busy = false;
    const play = async () => {
        leaving = true;
        try { await enter(game,variant,room); } catch (e) { leaving = false; throw e; }
    };
    const start = button('Старт',async () => {
        if (leaving) return;
        if (!started) await api('start',{room});
        started = true;
        await play();
    },true);
    const changeBots = async (action: string) => {
        try { await api(action,{room}); }
        catch (e) {
            if (statusOf(e) === 403) throw Error('Ботовете не са достъпни за тази игра.');
            throw e;
        }
        await refresh();
    };
    const add = button('+ Добави бот',()=>changeBots('addBot'));
    const remove = button('− Махни бот',()=>changeBots('removeBot'));
    const controls = document.createElement('div');
    controls.className = 'room-controls';
    controls.append(add,remove,start);
    start.disabled = add.disabled = true;
    remove.hidden = true;
    content.append(count,hint,roster,controls);
    if (code && share) content.append(share(game,code));
    let friends: HTMLDialogElement | undefined;
    content.append(button('Добави приятел',()=>{
        friends = friendsMenu(code && share ? share(game,code) : undefined);
    }),people,button('Отмени масата',()=>dialog.close()));
    const refresh = async () => {
        if (busy || leaving || !dialog.open) return;
        busy = true;
        try {
            const [state, table] = await Promise.all([api('sync',{playing:true}),api<Room>('room',{room})]);
            if (!dialog.open || leaving) return;
            seats = table.seats ?? seats;
            count.textContent = 'На масата · ' + table.here + ' / ' + seats;
            const full = table.here === seats;
            controls.hidden = !table.manual;
            if (!table.manual && full) return await play(); // previous server during a rolling update
            started = !!table.started;
            const min = table.min ?? seats;
            start.disabled = table.here < min;
            hint.textContent = full || min === seats ? '' : table.here < min ? 'Играе се от ' + min + ' до ' + seats + ' играчи.' : 'Можеш да започнеш или да изчакаш още играчи.';
            add.hidden = full;
            add.disabled = full;
            remove.hidden = !table.bots || started;
            roster.replaceChildren(label('span','Ти'));
            for (const p of table.roster ?? []) roster.append(label('span',p.name + (p.guest ? ' · гост' : '')));
            for (let i=0;i<table.bots;i++) roster.append(label('span','Бот ' + (i+1)));
            people.replaceChildren();
            for (const p of state.friends) {
                const row = person(p,state.now);
                const status = table.members.find(m => m.player === p.id)?.status;
                if (status || !full) row.append(status ? label('small',status === 'joined' ? 'На масата' : status === 'pending' ? 'Поканен' : 'Отказал')
                    : button('Покани',async () => { await api('invite',{room,player:p.id}); await refresh(); }));
                people.append(row);
            }
        } finally { busy = false; }
    };
    const load = () => refresh().catch(e => {
        if (statusOf(e) === 403 || statusOf(e) === 410) {
            clearInterval(timer);
            friends?.close();
            content.replaceChildren(button('Затвори',()=>dialog.close()));
            note.textContent = 'Играта приключи.';
        } else note.textContent = e.message;
    });
    const timer = setInterval(load,2500);
    const gone = () => { if (!leaving && !started) beacon('cancel',room); };
    addEventListener('pagehide',gone);
    dialog.addEventListener('close',()=>{
        clearInterval(timer);
        removeEventListener('pagehide',gone);
        if (!leaving && !started) void api('cancel',{room}).catch(()=>{});
    });
    await load();
}

function seatRequest<T>(guest: boolean, action: string, data: object) {
    return guest ? ask<T>('guest',{action,...data,guest:guestKey()}) : api<T>(action,data);
}

export function checkInvitation(game: string, code: string, guest: boolean) {
    return seatRequest(guest,'linkStatus',{game,code});
}

export async function joinSharedTable(game: string, code: string, title: string, guest: boolean, display: string) {
    const {room,variant} = await seatRequest<{room:string;variant:string}>(guest,'joinLink',{game,code,display});
    await waitForRoom(room,game,variant,title,guest);
}

// A guest waits here until the whole party is ready. A cancelled table never falls back to public play.
async function waitForRoom(room: string, game: string, variant: string, title: string, guest = false) {
    const { dialog, button, content, note } = setupPopup(title,'ЛИЧНА МАСА');
    const count = label('p','Чакаме другите играчи…');
    let closed = false; // the table is gone: nothing to leave
    let failed = false; // „Напусни“ did not reach the server: the next press closes all the same (the seat frees itself)
    const leave = button('Напусни',async () => {
        try { if (!closed && !failed) await seatRequest(guest,'leave',{room}); }
        catch (e) {
            if (statusOf(e) !== 403 && statusOf(e) !== 409) { failed = true; leave.textContent = 'Затвори'; throw e; }
        }
        dialog.close();
    });
    content.append(count,leave);
    dialog.oncancel = e => { e.preventDefault(); leave.click(); };
    let launching = false;
    async function refresh() {
        if (!dialog.open || launching || closed) return;
        try {
            const state = await seatRequest<{here:number;seats:number;min?:number;started?:boolean;bots?:number}>(guest,'ready',{room});
            if (!dialog.open || launching) return;
            count.textContent = 'На масата · ' + state.here + ' / ' + state.seats;
            note.textContent = '';
            failed = false;
            leave.textContent = 'Напусни';
            if (state.bots) count.textContent += ' · Ботове ' + state.bots;
            if (state.started === false && state.here >= (state.min ?? state.seats)) count.textContent += ' · Чакаме домакина';
            if (state.started ?? state.here === state.seats) {
                launching = true;
                leave.disabled = true;
                await enter(game,variant,room,guest);
            }
        } catch (e) {
            launching = false;
            leave.disabled = false;
            // A lost connection passes: the seat is kept and the next check goes on. Only a refusal ends the waiting.
            closed = statusOf(e) === 403;
            note.textContent = closed ? 'Играта приключи. Масата вече е закрита.' : (e as Error).message;
            if (closed) leave.textContent = 'Затвори';
        }
    }
    const timer = setInterval(refresh,4000);
    const gone = () => { if (!launching && !closed) beacon('leave',room,guest); };
    addEventListener('pagehide',gone);
    dialog.addEventListener('close',()=>{ clearInterval(timer); removeEventListener('pagehide',gone); });
    await refresh();
}

// Poll while a signed-in page is visible. Pending invitations stay server-side until answered.
export function watchInvites(playing: boolean, gameName: (id:string)=>string, badge?: (count:number)=>void) {
    let current: HTMLDialogElement | undefined;
    let stopped = false;
    let busy = false;
    async function sync() {
        if (stopped || busy || document.hidden) return;
        busy = true;
        try {
            const state = await api('sync',{playing});
            if (stopped || document.hidden) return;
            badge?.(state.requests.length);
            const invitation = state.invites[0];
            if (!invitation) { current?.close(); return; }
            if (current?.open && current.dataset.room === invitation.id) return;
            current?.close();
            const { id:room, game, name, variant } = invitation;
            const { dialog, content, button } = popup('Покана за игра');
            current = dialog;
            dialog.dataset.room = room;
            dialog.oncancel = e => e.preventDefault();
            const join = button('Включи се',async () => {
                await api('join',{room});
                dialog.close();
                await waitForRoom(room,game,variant,gameName(game));
            },true);
            content.append(label('p',name + ' те кани на ' + gameName(game)),join,
                button('Откажи',async () => { await api('refuse',{room}); dialog.close(); }));
        } catch { /* Retry on the next heartbeat. */ }
        finally { busy = false; }
    }
    void sync();
    const timer = setInterval(sync,10000);
    document.addEventListener('visibilitychange',sync);
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange',sync); current?.close(); };
}
