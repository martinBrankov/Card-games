import { defineGame } from '../base/GameEntry';
import { AssociationsGame } from './AssociationsGame';

const SERVER_KEY = 'associations:server';

/**
 * The page link decides the server and the invite: `play.html?game=associations&room=123456&server=wss://…`.
 * A server given once is remembered on the device (`server=demo` forgets it and goes back to the demo).
 */
function fromPage(): { serverUrl: string | null; inviteCode: string | null; pageUrl: string } {
    const location = globalThis.location as Location | undefined;
    const params = new URLSearchParams(location?.search ?? '');
    let serverUrl: string | null = null;
    try {
        const asked = params.get('server');
        if (asked === 'demo') globalThis.localStorage?.removeItem(SERVER_KEY);
        else if (asked && /^wss?:\/\//.test(asked)) globalThis.localStorage?.setItem(SERVER_KEY, asked);
        serverUrl = asked === 'demo' ? null : (globalThis.localStorage?.getItem(SERVER_KEY) ?? null);
    } catch {
        serverUrl = params.get('server');
    }
    const room = params.get('room');
    return {
        serverUrl,
        inviteCode: room && /^\d{6}$/.test(room) ? room : null,
        pageUrl: location ? `${location.origin}${location.pathname}` : '',
    };
}

/** How core starts „Съзвучия“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new AssociationsGame({ ...settings, ...fromPage() }, host),
    sounds(game: AssociationsGame, play) {
        game.output.on('joined').subscribe(() => play('notify'));
        game.output.on('roundStarted').subscribe(() => play('deal'));
        game.output.on('confirmed').subscribe(() => play('click'));
        game.output.on('revealed').subscribe(({ gain }) => play(gain > 0 ? 'chip' : 'flip'));
        game.output.on('gameOver').subscribe(({ won }) => play(won ? 'win' : 'lose'));
        game.output.on('problem').subscribe(() => play('error'));
    },
});
