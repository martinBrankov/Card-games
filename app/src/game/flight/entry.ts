import { defineGame } from '../base/GameEntry';
import { FlightGame } from './FlightGame';

const SERVER_KEY = 'flight:server';

/** `play.html?game=flight&server=wss://…` plays in a real room (remembered on the device); `server=demo` goes back to the room in the page. */
function serverFromPage(): string | null {
    const params = new URLSearchParams((globalThis.location as Location | undefined)?.search ?? '');
    try {
        const asked = params.get('server');
        if (asked === 'demo') globalThis.localStorage?.removeItem(SERVER_KEY);
        else if (asked && /^wss?:\/\//.test(asked)) globalThis.localStorage?.setItem(SERVER_KEY, asked);
        return asked === 'demo' ? null : (globalThis.localStorage?.getItem(SERVER_KEY) ?? null);
    } catch {
        return params.get('server');
    }
}

/** How core starts „Полет“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new FlightGame({ ...settings, serverUrl: serverFromPage() }, host),
    sounds(game: FlightGame, play) {
        game.output.on('placed').subscribe(() => play('chip'));
        game.output.on('takeOff').subscribe(() => play('deal'));
        game.output.on('cashed').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
        game.output.on('denied').subscribe(() => play('error'));
    },
});
