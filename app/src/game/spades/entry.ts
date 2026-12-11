import { defineGame } from '../base/GameEntry';
import { SpadesGame } from './SpadesGame';

/** How core starts SpadesGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SpadesGame(settings, host),
    sounds(game: SpadesGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('bid').subscribe(() => play('tick'));
        game.output.on('cardPlayed').subscribe(() => play('click'));
        game.output.on('trickTaken').subscribe(({ ours }) => ours && play('chip'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
