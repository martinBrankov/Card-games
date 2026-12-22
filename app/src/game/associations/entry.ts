import { rememberedServer } from '../base/GameStorage';
import type { GameHost } from '../base/GameHost';
import { defineGame } from '../base/GameEntry';
import { AssociationsGame } from './AssociationsGame';

const SERVER_KEY = 'associations:server';

/**
 * The page link decides the server and the invite: `play.html?game=associations&room=123456&server=wss://…`.
 * A server given once is remembered on the device (`server=demo` forgets it and goes back to the demo).
 */
function fromPage(host: GameHost): { serverUrl: string | null; inviteCode: string | null; pageUrl: string } {
    const room = host.page.param('room');
    return {
        serverUrl: rememberedServer(host.page, host.storage, SERVER_KEY),
        inviteCode: room && /^\d{6}$/.test(room) ? room : null,
        pageUrl: host.page.url,
    };
}

/** How core starts „Съзвучия“ and which sounds go with its output. */
export const entry = defineGame({
    create: (settings, host) => new AssociationsGame({ ...settings, ...fromPage(host) }, host),
    sounds(game: AssociationsGame, play) {
        game.output.on('joined').subscribe(() => play('notify'));
        game.output.on('roundStarted').subscribe(() => play('deal'));
        game.output.on('confirmed').subscribe(() => play('click'));
        game.output.on('revealed').subscribe(({ gain }) => play(gain > 0 ? 'chip' : 'flip'));
        game.output.on('gameOver').subscribe(({ won }) => play(won ? 'win' : 'lose'));
        game.output.on('problem').subscribe(() => play('error'));
    },
});
