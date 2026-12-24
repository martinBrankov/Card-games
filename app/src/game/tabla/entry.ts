import { defineGame } from '../base/GameEntry';
import { TablaGame } from './TablaGame';

/** How core starts TablaGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new TablaGame(settings, host),
    sounds(game: TablaGame, play) {
        game.output.on('rolled').subscribe(() => play('deal'));
        game.output.on('moved').subscribe(({ hit }) => play(hit ? 'chip' : 'flip'));
        game.output.on('blocked').subscribe(() => play('error'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
