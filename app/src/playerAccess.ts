import { activeSession, SESSION_CHANNEL, type Session } from '../../shared/playerSession';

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

/** The deployed lobby chooses its account store. No fallback to a local profile on service failure. */
export async function requirePlayer(): Promise<void> {
    // The isolated Vite development server and component smoke runner do not ship the lobby.
    if (import.meta.env.DEV) return;
    const lobby = new URL('./lobby/', location.href);
    const version = new URLSearchParams(location.search).get('v');
    if (version) lobby.searchParams.set('v', version);
    let local: boolean;
    let initial: Session;
    try {
        const response = await fetch(new URL('version.json', lobby), {
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) return signIn(lobby);
        const { auth } = await response.json();
        if (auth !== 'local' && auth !== 'server') return signIn(lobby);
        local = auth === 'local';
        initial = await activeSession(local, lobby);
    } catch {
        return signIn(lobby);
    }
    if (!initial) return signIn(lobby);

    const player = initial;
    let leaving = false;
    function leave() {
        if (leaving) return;
        leaving = true;
        void signIn(lobby);
    }

    async function check() {
        if (leaving) return;
        const current = await activeSession(local, lobby).catch(() => null);
        if (!current || current.name !== player.name || current.expires !== player.expires) leave();
    }

    window.setTimeout(leave, Math.max(0, player.expires - Date.now()));
    if ('BroadcastChannel' in window) {
        const channel = new BroadcastChannel(SESSION_CHANNEL);
        channel.onmessage = check;
    }
    window.addEventListener('pageshow', event => { if (event.persisted) void check(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
    window.setInterval(() => { if (!document.hidden) void check(); }, 15000);
}
