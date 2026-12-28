import { playsOnline } from '../../shared/siteApi';
import { api, enter, popup, privateTable } from '../../shared/social';
import type { Player } from './playerAccess';
import { GAMES } from './core/game/catalog';

export const ONLINE_GAMES: readonly string[] = GAMES.filter(g => g.online).map(g => g.id);

export function offersOnline(game: string | null, player: Player | null, params: URLSearchParams, enabled = true): boolean {
    return enabled && !!game && ONLINE_GAMES.includes(game) && !params.get('server') && player?.auth === 'supabase' && playsOnline();
}

export async function chooseVariant(): Promise<string> {
    const { dialog, content, button } = popup('Избери вид табла');
    dialog.oncancel = e => e.preventDefault();
    return new Promise(resolve => {
        for (const [id,label] of [['classic','Класическа табла'],['nack','Накгамон'],['hyper','Хипергамон · 3 пула']]) {
            content.append(button(label,()=>{ dialog.close(); resolve(id); },id==='classic'));
        }
    });
}

export async function chooseMode(game: string, name: string, seats = 2, variant?: string): Promise<void> {
    const { dialog, content, button } = popup(name);
    dialog.oncancel = e => e.preventDefault();
    return new Promise(resolve => {
        const modes = () => content.replaceChildren(
            button('Мултиплеър',()=>content.replaceChildren(
                button('Автоматично търсене',()=>enter(game,variant),true),
                button('Създай маса',()=>privateTable(game,name,seats,variant)),
                button('Назад',modes),
            ),true),
            button(seats > 2 ? 'Игра с ботове' : 'Игра с бот',()=>{ dialog.close(); resolve(); }),
        );
        modes();
    });
}

export async function beforePlay(game: string, name: string, seats: number | undefined, online: boolean) {
    const preview = document.createElement('div');
    preview.className = game === 'tabla' ? 'mode-preview tabla-preview' : 'mode-preview';
    if (game === 'tabla') {
        const { tablaPreview } = await import('./core/tablaPreview');
        preview.append(tablaPreview());
    }
    document.body.append(preview);
    try {
        const available = online ? api('sync',{game,playing:true}).then(s=>s.available).catch(()=>false) : false;
        const variant = game === 'tabla' ? await chooseVariant() : undefined;
        if (variant) {
            const url = new URL(location.href);
            url.searchParams.set('variant',variant);
            history.replaceState(history.state,'',url);
        }
        if (await available) await chooseMode(game,name,seats,variant);
    } finally { preview.remove(); }
}
