import { defineGame } from '../base/GameEntry';
import { RunesGame } from './RunesGame';

/** How core starts RunesGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new RunesGame(settings, host),
    sounds(game: RunesGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('played').subscribe(({ special }) => play(special ? 'chip' : 'flip'));
        game.output.on('drew').subscribe(() => play('click'));
        game.output.on('roundOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
