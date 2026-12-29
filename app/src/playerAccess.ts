import { playsOnline } from '../../shared/siteApi';
import { watchInvites } from '../../shared/social';
import { gameInfo } from './core/game/catalog';
import { activeSession, AUTH_MODES, SESSION_CHANNEL, type AuthMode, type Session } from '../../shared/playerSession';

/** The lobby of this deploy, for the version of the page. */
export function lobbyUrl(): URL {
    const lobby = new URL('./lobby/', location.href);
    const version = new URLSearchParams(location.search).get('v');
    if (version) lobby.searchParams.set('v', version);
    return lobby;
}

/** To the lobby's sign-in and back to this page. Never resolves: the page must not go on while the browser navigates away. */
export function signIn(lobby = lobbyUrl()): Promise<never> {
    document.body.inert = true;
    document.body.style.visibility = 'hidden';
    lobby.searchParams.set('login', '1');
    // Keep game parameters in this tab, never in the lobby URL or in another origin.
    try {
        sessionStorage.setItem('lobby.resume', location.href);
    } catch {
        // Without storage the player signs in and opens the page again.
    }
    location.replace(lobby);
    return new Promise<never>(() => {});
}

/** The signed-in player of a game page. */
export interface Player {
    /** Lobby username (display spelling). */
    name: string;
    /** Where the account lives (`LOBBY_AUTH` of the lobby): `local` = this browser, `server` = server/lobby-auth, `supabase`. */
    auth: AuthMode;
    /** Address of the lobby; its account service is at `auth/` below it. */
    lobby: URL;
}

/** For a page only for signed-in players (the showcase): a guest goes to the lobby to sign in. */
export async function requirePlayer(): Promise<Player | null> {
    // The isolated Vite development server and component smoke runner do not ship the lobby.
    if (import.meta.env.DEV) return null;
    return await currentPlayer() ?? signIn();
}

/**
 * The signed-in player, or null: a guest plays every game without an account. The deployed lobby chooses its account
 * store; when it does not answer the player is a guest, never somebody of another store. A player who signs out (or
 * changes account) in another tab leaves the page.
 */
export async function currentPlayer(): Promise<Player | null> {
    if (import.meta.env.DEV) return null;
    const lobby = lobbyUrl();
    let mode: AuthMode;
    let initial: Session;
    try {
        const response = await fetch(new URL('version.json', lobby), {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) return null;
        const { auth } = await response.json();
        if (!AUTH_MODES.includes(auth)) return null;
        mode = auth;
        initial = await activeSession(mode, lobby);
    } catch {
        return null;
    }
    if (!initial) return null;

    const player = initial;
    const stop = mode === 'supabase' && playsOnline()
        ? watchInvites(true, id => gameInfo(id)?.name ?? id) : undefined;
    let leaving = false;
    function leave() {
        if (leaving) return;
        leaving = true;
        stop?.();
        void signIn(lobby);
    }

    async function check() {
        if (leaving) return;
        const current = await activeSession(mode, lobby).catch(() => null);
        if (!current || current.name !== player.name || current.stamp !== player.stamp) leave();
    }

    if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel(SESSION_CHANNEL);
        channel.onmessage = check;
    }
    window.addEventListener('pageshow', event => { if (event.persisted) void check(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
    window.setInterval(() => { if (!document.hidden) void check(); }, 15000);
    return { name: player.name, auth: mode, lobby };
}
