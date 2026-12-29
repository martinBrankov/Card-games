import { playsOnline } from '../../shared/siteApi';
import { enter, onlineAvailable, popup, privateTable } from '../../shared/social';
import type { Player } from './playerAccess';
import { GAMES } from './core/game/catalog';

export const ONLINE_GAMES: readonly string[] = GAMES.filter(g => g.online).map(g => g.id);

/** An online game against people: for players with an account of the site and for guests (null). */
export function offersOnline(game: string | null, player: Player | null, params: URLSearchParams, enabled = true): boolean {
    return enabled && !!game && ONLINE_GAMES.includes(game) && !params.get('server') && (!player || player.auth === 'supabase') && playsOnline();
}

export async function chooseVariant(): Promise<string> {
    const { dialog, content, button } = popup('Избери вид табла');
    dialog.oncancel = e => e.preventDefault();
    return new Promise(resolve => {
        for (const [id,label] of [['classic','Табла'],['tapa','Тапа'],['dilbara','Дилбара']]) {
            content.append(button(label,()=>{ dialog.close(); resolve(id); },id==='classic'));
        }
    });
}

/** `signIn`: given for a guest, who finds opponents too; a table with friends needs an account. */
export async function chooseMode(game: string, name: string, seats = 2, variant?: string, signIn?: () => unknown): Promise<void> {
    const { dialog, content, button } = popup(name);
    dialog.classList.add('game-setup');
    const panel = document.createElement('div');
    panel.className = 'setup-panel';
    panel.append(...Array.from(dialog.children));
    dialog.append(panel);
    dialog.oncancel = e => e.preventDefault();
    return new Promise(resolve => {
        const modes = () => content.replaceChildren(
            button('Мултиплеър',()=>content.replaceChildren(
                button('Автоматично търсене',()=>enter(game,variant,undefined,!!signIn),true),
                signIn ? button('Влез, за да играеш с приятели',signIn) : button('Създай маса',()=>privateTable(game,name,seats,variant)),
                button('Назад',modes),
            ),true),
            button(seats > 2 ? 'Игра с ботове' : 'Игра с бот',()=>{ dialog.close(); resolve(); }),
        );
        modes();
    });
}

/** The server did not say whether there is an online game: the player decides, instead of a bot game out of nowhere. */
async function askAgain(name: string, message: string, seats = 2): Promise<boolean> {
    const { dialog, content, button, note } = popup(name);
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
