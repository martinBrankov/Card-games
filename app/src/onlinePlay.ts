import { playsOnline } from '../../shared/siteApi';
import { checkInvitation, setupPopup, joinSharedTable, SocialError, enter, onlineAvailable, privateTable } from '../../shared/social';
import { lobbyUrl, type Player } from './playerAccess';
import { GAMES } from './core/game/catalog';

export const ONLINE_GAMES: readonly string[] = GAMES.filter(g => g.online).map(g => g.id);

/** An online game against people: for players with an account of the site and for guests (null). */
export function offersOnline(game: string | null, player: Player | null, params: URLSearchParams, enabled = true): boolean {
    return enabled && !!game && ONLINE_GAMES.includes(game) && !params.get('server') && (!player || player.auth === 'supabase') && playsOnline();
}

export async function chooseVariant(): Promise<string> {
    const { dialog, content, button } = setupPopup('Избери вид табла');
    dialog.oncancel = e => e.preventDefault();
    return new Promise(resolve => {
        for (const [id,label] of [['classic','Табла'],['tapa','Тапа'],['dilbara','Дилбара']]) {
            content.append(button(label,()=>{ dialog.close(); resolve(id); },id==='classic'));
        }
    });
}

/** The answer of `Check` without a connection: nobody refused, so the choices against people stay in sight, switched off. */
const NO_CONNECTION = 'no connection';
/** Whether the online game is there now: the server's answer, `NO_CONNECTION`, or its error as a text. */
type Check = () => Promise<boolean | string>;
const RECHECK_MS = 4000;

/**
 * Without a connection `buttons` are off and `note` says what they need; they come back by themselves with it.
 * Returns what ends the watching.
 */
function needConnection(buttons: HTMLButtonElement[], note: HTMLElement, check: Check, connected: boolean): () => void {
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    const lost = () => {
        for (const b of buttons) b.disabled = true;
        note.textContent = navigator.onLine ? 'Няма връзка със сървъра. За мултиплейър е нужен достъп до интернет.' : 'За мултиплейър е нужен достъп до интернет.';
        timer ??= setInterval(again,RECHECK_MS);
    };
    const again = async () => {
        const answer = await check();
        if (stopped || !timer) return;
        if (answer === NO_CONNECTION) return lost();
        clearInterval(timer);
        timer = undefined;
        for (const b of buttons) b.disabled = answer !== true;
        note.textContent = answer === true ? '' : typeof answer === 'string' ? answer : 'Мултиплейърът за тази игра сега е изключен.';
    };
    const back = () => { if (timer) void again(); };
    addEventListener('offline',lost);
    addEventListener('online',back);
    if (!connected) lost();
    return () => {
        stopped = true;
        clearInterval(timer);
        removeEventListener('offline',lost);
        removeEventListener('online',back);
    };
}

/**
 * `signIn`: given for a guest, who finds opponents too; a table with friends needs an account.
 * `check`: asks again whether the online game is there; `connected`: false = it had no connection the first time.
 */
export async function chooseMode(game: string, name: string, seats = 2, variant?: string, signIn?: () => unknown,
    check: Check = onlineCheck(game,!!signIn), connected = true): Promise<void> {
    const { dialog, content, button, note } = setupPopup(name);
    dialog.oncancel = e => e.preventDefault();
    const people = [
        button('Намери играч',()=>enter(game,variant,undefined,!!signIn),true),
        signIn ? button('Влез, за да играеш с приятели',signIn) : button('Създай маса',async ()=>{
            const { sharePanel } = await import('./core/roomShare');
            await privateTable(game,name,seats,variant,sharePanel);
        }),
    ];
    dialog.addEventListener('close',needConnection(people,note,check,connected));
    return new Promise(resolve => {
        content.append(
            ...people,
            button(seats > 2 ? 'Игра с ботове' : 'Игра с бот',()=>{ dialog.close(); resolve(); }),
            button('Към лобито',()=>location.assign(lobbyUrl())),
        );
    });
}

function onlineCheck(game: string, guest: boolean): Check {
    return async () => {
        if (!navigator.onLine) return NO_CONNECTION;
        return onlineAvailable(game,guest).catch((e: Error)=>e instanceof SocialError && e.status === 0 ? NO_CONNECTION : e.message);
    };
}

/** The server did not say whether there is an online game: the player decides, instead of a bot game out of nowhere. */
async function askAgain(name: string, message: string, seats = 2): Promise<boolean> {
    const { dialog, content, button, note } = setupPopup(name, 'МУЛТИПЛЕЪР');
    dialog.oncancel = e => e.preventDefault();
    note.textContent = message;
    return new Promise(resolve => {
        const answer = (text: string, again: boolean) => button(text,()=>{ dialog.close(); resolve(again); },again);
        content.append(answer('Опитай пак',true),answer(seats > 2 ? 'Игра с ботове' : 'Игра с бот',false));
    });
}

export async function beforePlay(game: string, name: string, seats: number | undefined, online: boolean, signIn?: () => unknown) {
    const preview = document.createElement('div');
    preview.className = game === 'tabla' ? 'mode-preview tabla-preview' : 'mode-preview';
    if (game === 'tabla') {
        const { tablaPreview } = await import('./core/tablaPreview');
        preview.append(tablaPreview());
    }
    document.body.append(preview);
    try {
        const check = onlineCheck(game,!!signIn);
        const available = online ? check() : false;
        const variant = game === 'tabla' ? await chooseVariant() : undefined;
        if (variant) {
            const url = new URL(location.href);
            url.searchParams.set('variant',variant);
            history.replaceState(history.state,'',url);
        }
        let answer: boolean | string = await available;
        while (typeof answer === 'string' && answer !== NO_CONNECTION && await askAgain(name,'Онлайн играта не отговаря. ' + answer,seats)) answer = await check();
        if (answer === true || answer === NO_CONNECTION) await chooseMode(game,name,seats,variant,signIn,check,answer === true);
    } finally { preview.remove(); }
}

/** Opening a link is read-only until the visitor chooses to take a seat. */
export async function sharedInvitation(game: string, name: string, code: string, guest: boolean, enabled: boolean, lobby: URL, login: () => unknown) {
    const { dialog, content, button, note } = setupPopup(name,'ЛИЧНА МАСА');
    const back = () => location.replace(lobby);
    dialog.oncancel = e => { e.preventDefault(); back(); };
    const exit = button('Към лобито',back);
    if (enabled && /^[a-f0-9-]{36}$/.test(code)) {
        note.textContent = 'Проверяваме поканата…';
        try { await checkInvitation(game,code,guest); }
        catch (e) {
            note.textContent = (e as Error).message;
            content.append(exit);
            return;
        }
        note.textContent = '';
        const input = document.createElement('input');
        input.placeholder = 'Име за тази маса';
        input.setAttribute('aria-label',input.placeholder);
        input.maxLength = 24;
        input.setAttribute('autocomplete','nickname');
        input.className = 'room-name';
        const join = button(guest ? 'Присъедини се като гост' : 'Присъедини се',async ()=>{
            if (guest && !input.value.trim()) {
                input.focus();
                throw Error('Въведи име за масата.');
            }
            try { await joinSharedTable(game,code,name,guest,input.value.trim()); }
            catch (e) {
                if (!(e instanceof SocialError)) throw e;
                if (e.status === 410) {
                    content.replaceChildren(exit);
                    note.textContent = 'Играта приключи.';
                } else if (e.status === 409) note.textContent = 'Масата е пълна или домакинът не е на линия.';
                else if (e.status === 403) note.textContent = 'Поканата е изтекла или масата е недостъпна.';
                else throw e;
            }
        },true);
        if (guest) {
            input.onkeydown = e => { if (e.key === 'Enter') join.click(); };
            content.append(input,join,button('Вход с профил',()=>{
                try { sessionStorage.setItem('gamuko.joinAfterLogin',code); } catch { /* explicit join instead */ }
                return login();
            }));
        } else {
            content.append(join);
            try {
                if (sessionStorage.getItem('gamuko.joinAfterLogin') === code) {
                    sessionStorage.removeItem('gamuko.joinAfterLogin');
                    join.click();
                }
            } catch { /* explicit join instead */ }
        }
    } else note.textContent = 'Поканата е невалидна или онлайн играта е изключена.';
    content.append(exit);
}
