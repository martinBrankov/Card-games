import { defineGame } from '../base/GameEntry';
import { RummyGame } from './RummyGame';

/** How core starts RummyGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new RummyGame(settings, host),
    sounds(game: RummyGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('drew').subscribe(() => play('flip'));
        game.output.on('discarded').subscribe(() => play('click'));
        game.output.on('knocked').subscribe(() => play('notify'));
        game.output.on('handEnd').subscribe(({ win }) => play(win ? 'win' : 'lose'));
        game.output.on('gameOver').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
