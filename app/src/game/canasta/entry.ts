import { defineGame } from '../base/GameEntry';
import { CanastaGame } from './CanastaGame';

/** How core starts CanastaGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CanastaGame(settings, host),
    sounds(game: CanastaGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('drew').subscribe(() => play('flip'));
        game.output.on('melded').subscribe(({ canasta }) => play(canasta ? 'notify' : 'chip'));
        game.output.on('discarded').subscribe(() => play('click'));
        game.output.on('refused').subscribe(() => play('error'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
