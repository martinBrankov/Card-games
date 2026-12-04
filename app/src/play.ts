import './play.css';
import { App } from './core/App';
import { gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';
import { NetworkSession } from './core/net/NetworkSession';

/** play.html?game=santase&pack=blue-night — one game, full screen. */

function byId<T extends HTMLElement>(id: string): T {
    const el = document.getElementById(id);
    if (!el) throw new Error(`#${id} missing in play.html`);
    return el as T;
}

const params = new URLSearchParams(location.search);
const gameId = params.get('game');
const pack = params.get('pack');
const info = gameInfo(gameId ?? '');
byId('title').textContent = info?.name ?? 'Игра';
document.title = `${info?.name ?? 'Игра'} · Card Games`;

/**
 * „Съзвучия“ online: `?server=wss://host/path` (or the `associations-server` meta tag) is the authoritative server,
 * `&room=ABC123` an invite. Without a server the game runs an offline room with bots.
 */
function onlineExtras(): object | undefined {
    if (gameId !== 'associations') return undefined;
    const server = params.get('server') || document.querySelector<HTMLMetaElement>('meta[name="associations-server"]')?.content || '';
    const room = params.get('room')?.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || null;
    const name = params.get('name')?.slice(0, 20) ?? '';
    return { room, playerName: name, session: server ? () => new NetworkSession(server) : null };
}

App.play({ stageHost: byId('stage'), game: gameId, pack, extras: onlineExtras() })
    .then(({ app, game }) => {
        byId<HTMLButtonElement>('restart').onclick = () => game.commands.emit('restart');
        const sound = app.injector.get(SOUND);
        const mute = byId<HTMLButtonElement>('mute');
        const show = () => (mute.textContent = sound.muted ? '🔇' : '🔊');
        mute.onclick = () => (sound.muted = !sound.muted);
        sound.onMuteChange(show);
        show();
    })
    .catch((error: unknown) => {
        console.error(error);
        const pre = document.createElement('pre');
        pre.className = 'play-error';
        pre.textContent = `Грешка при стартиране:\n${String((error as Error)?.stack ?? error)}`;
        byId('stage').append(pre);
    });
