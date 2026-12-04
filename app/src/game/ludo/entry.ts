import { defineGame } from '../base/GameEntry';
import { LudoGame } from './LudoGame';

/** How core starts LudoGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new LudoGame(settings, host),
    sounds(game: LudoGame, play) {
        game.output.on('rolled').subscribe(() => play('deal'));
        game.output.on('moved').subscribe(({ knocked }) => play(knocked ? 'lose' : 'flip'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
