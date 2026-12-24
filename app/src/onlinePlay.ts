import { PLATFORM_API, playsOnline } from '../../shared/siteApi';
import { supabaseAccessToken } from '../../shared/supabaseAuth';
import type { Player } from './playerAccess';
import { GAMES } from './core/game/catalog';

/**
 * Online games against other players on the site's own domain (gamuko.com): before such a game starts, the page asks
 * how to play (Martin: „една игра шах с 2 опции игра с друг играч или игра с бот“). „Игра с друг играч“ asks our
 * server for a one-time ticket of the site's operator for this player (POST /platform/v1/play with the player's
 * Supabase token; the operator's key never reaches the browser) and opens the game's server with it
 * (`api.gamuko.com/games/<game>/enter#ticket`), which leaves its session cookie and comes back to
 * `play.html?game=<game>&server=wss://…`. The game finds its opponents there (server/platform: ChessServer, BelotServer).
 */

/** The games with an online version our server runs (`online` in their game.json: how many sit at a table). */
export const ONLINE_GAMES: readonly string[] = GAMES.filter((g) => g.online).map((g) => g.id);

const TIMEOUT_MS = 12000;

/** True if the page should offer the online game: one of ONLINE_GAMES, on gamuko.com, signed in with Supabase. */
export function offersOnline(game: string | null, player: Player | null, params: URLSearchParams): boolean {
    return !!game && ONLINE_GAMES.includes(game) && !params.get('server') && player?.auth === 'supabase' && playsOnline();
}

/** A ticket of our server for `game` and this player: the address that opens the online game. */
async function ticketUrl(game: string): Promise<string> {
    const token = await supabaseAccessToken();
    if (!token) throw new Error('Влез отново в профила си.');
    const response = await fetch(PLATFORM_API + 'play', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify({ game }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(response.status === 403 ? 'Онлайн играта е спряна в момента.' : 'Сървърът не отговаря. Опитай пак.');
    const { url } = await response.json();
    if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Сървърът не отговаря. Опитай пак.');
    return url;
}

function button(text: string, primary: boolean): HTMLButtonElement {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = primary ? 'mode-choice primary' : 'mode-choice';
    node.textContent = text;
    return node;
}

/**
 * Asks how to play `name` (a table for `seats`) and, for „Игра с друг играч“, leaves for the game's server (the promise then never resolves).
 * Resolves when the player chose „Игра с бот“ (the game's own computer opponent).
 */
export function chooseMode(game: string, name: string, seats = 2): Promise<void> {
    const dialog = document.createElement('div');
    dialog.className = 'mode-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', name);
    const card = document.createElement('div');
    card.className = 'mode-card';
    const title = document.createElement('h1');
    title.textContent = name;
    const text = document.createElement('p');
    text.textContent = 'Как ще играеш?';
    const online = button(seats > 2 ? 'Игра с други играчи' : 'Игра с друг играч', true);
    const computer = button(seats > 2 ? 'Игра с ботове' : 'Игра с бот', false);
    const note = document.createElement('p');
    note.className = 'mode-note';
    note.setAttribute('role', 'status');
    card.append(title, text, online, computer, note);
    dialog.append(card);
    document.body.append(dialog);
    online.focus();
    return new Promise((resolve) => {
        computer.onclick = () => {
            dialog.remove();
            resolve();
        };
        online.onclick = async () => {
            online.disabled = computer.disabled = true;
            note.textContent = 'Свързване…';
            try {
                location.assign(await ticketUrl(game));
            } catch (error) {
                note.textContent = (error as Error).message;
                online.disabled = computer.disabled = false;
            }
        };
    });
}
