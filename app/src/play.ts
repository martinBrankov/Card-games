import './play.css';
import { App } from './core/App';
import { gameInfo } from './core/game/catalog';
import { SOUND } from './core/di/tokens';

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
// opened from the lobby (lobby/, `from=lobby`): „‹ Игри“ goes back there, with the same version
if (params.get('from') === 'lobby') {
    const version = params.get('v');
    byId<HTMLAnchorElement>('back').href = `./lobby/${version ? `?v=${encodeURIComponent(version)}` : ''}`;
}
document.title = `${info?.name ?? 'Игра'} · Card Games`;

App.play({ stageHost: byId('stage'), game: gameId, pack })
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
