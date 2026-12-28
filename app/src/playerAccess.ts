import { playsOnline } from '../../shared/siteApi';
import { watchInvites } from '../../shared/social';
import { gameInfo } from './core/game/catalog';
import { activeSession, AUTH_MODES, SESSION_CHANNEL, type AuthMode, type Session } from '../../shared/playerSession';

/** Do not continue evaluating a game entry while the browser is navigating away. */
function signIn(lobby: URL): Promise<never> {
    document.body.inert = true;
    document.body.style.visibility = 'hidden';
    lobby.searchParams.set('login', '1');
    // Keep game parameters in this tab, never in the lobby URL or in another origin.
    try {
        sessionStorage.setItem('lobby.resume', location.href);
    } catch {
        // Even when storage is disabled the game remains blocked.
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

/**
 * The deployed lobby chooses its account store. No fallback to a local profile on service failure.
 * Resolves with the player (null on the development server, which has no lobby); never resolves while it signs in.
 */
export async function requirePlayer(): Promise<Player | null> {
    // The isolated Vite development server and component smoke runner do not ship the lobby.
    if (import.meta.env.DEV) return null;
    const lobby = new URL('./lobby/', location.href);
    const version = new URLSearchParams(location.search).get('v');
    if (version) lobby.searchParams.set('v', version);
    let mode: AuthMode;
    let initial: Session;
    try {
        const response = await fetch(new URL('version.json', lobby), {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) return signIn(lobby);
        const { auth } = await response.json();
        if (!AUTH_MODES.includes(auth)) return signIn(lobby);
        mode = auth;
        initial = await activeSession(mode, lobby);
    } catch {
        return signIn(lobby);
    }
    if (!initial) return signIn(lobby);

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
