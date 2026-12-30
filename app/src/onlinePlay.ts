import { playsOnline } from '../../shared/siteApi';
import { checkInvitation, setupPopup, joinSharedTable, SocialError, enter, onlineAvailable, privateTable } from '../../shared/social';
import type { Player } from './playerAccess';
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

/** `signIn`: given for a guest, who finds opponents too; a table with friends needs an account. */
export async function chooseMode(game: string, name: string, seats = 2, variant?: string, signIn?: () => unknown): Promise<void> {
    const { dialog, content, button } = setupPopup(name);
    dialog.oncancel = e => e.preventDefault();
    return new Promise(resolve => {
        const modes = () => content.replaceChildren(
            button('Мултиплеър',()=>content.replaceChildren(
                button('Автоматично търсене',()=>enter(game,variant,undefined,!!signIn),true),
                signIn ? button('Влез, за да играеш с приятели',signIn) : button('Създай маса',async ()=>{
                    const { sharePanel } = await import('./core/roomShare');
                    await privateTable(game,name,seats,variant,sharePanel);
                }),
                button('Назад',modes),
            ),true),
            button(seats > 2 ? 'Игра с ботове' : 'Игра с бот',()=>{ dialog.close(); resolve(); }),
        );
        modes();
    });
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
        // True / false: the server's answer; a text: there was none.
        const check = () => onlineAvailable(game,!!signIn).catch((e: Error)=>e.message);
        const available = online ? check() : false;
        const variant = game === 'tabla' ? await chooseVariant() : undefined;
        if (variant) {
            const url = new URL(location.href);
            url.searchParams.set('variant',variant);
            history.replaceState(history.state,'',url);
        }
        let answer: boolean | string = await available;
        while (typeof answer === 'string' && await askAgain(name,'Онлайн играта не отговаря. ' + answer,seats)) answer = await check();
        if (answer === true) await chooseMode(game,name,seats,variant,signIn);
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
