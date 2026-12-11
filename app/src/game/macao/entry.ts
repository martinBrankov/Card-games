import { defineGame } from '../base/GameEntry';
import { MacaoGame } from './MacaoGame';

/** How core starts MacaoGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MacaoGame(settings, host),
    sounds(game: MacaoGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('played').subscribe(() => play('click'));
        game.output.on('drew').subscribe(() => play('flip'));
        game.output.on('won').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
