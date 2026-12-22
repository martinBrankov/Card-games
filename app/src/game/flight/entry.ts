import { rememberedServer } from '../base/GameStorage';
import { defineGame } from '../base/GameEntry';
import { FlightGame } from './FlightGame';

/** `play.html?game=flight&server=wss://…` plays in a real room (remembered on the device); `server=demo` goes back to the room in the page. */
const SERVER_KEY = 'flight:server';

/** How core starts „Полет“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new FlightGame({ ...settings, serverUrl: rememberedServer(host.page, host.storage, SERVER_KEY) }, host),
    sounds(game: FlightGame, play) {
        game.output.on('placed').subscribe(() => play('chip'));
        game.output.on('takeOff').subscribe(() => play('dash'));
        game.output.on('cashed').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
        game.output.on('denied').subscribe(() => play('error'));
    },
});
