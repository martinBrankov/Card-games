import { defineGame } from '../base/GameEntry';
import { DamaGame } from './DamaGame';

/** How core starts DamaGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new DamaGame(settings, host),
    sounds(game: DamaGame, play) {
        game.output.on('moved').subscribe(({ capture, crowned }) => play(crowned ? 'notify' : capture ? 'chip' : 'flip'));
        game.output.on('gameOver').subscribe(({ win, draw }) => play(win ? 'win' : draw ? 'notify' : 'lose'));
    },
});
