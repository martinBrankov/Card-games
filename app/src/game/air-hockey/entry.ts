import { defineGame } from '../base/GameEntry';
import { AirHockeyGame } from './AirHockeyGame';

/** How core starts AirHockeyGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new AirHockeyGame(settings, host),
    sounds(game: AirHockeyGame, play) {
        game.output.on('hit').subscribe(() => play('click'));
        game.output.on('goal').subscribe(({ scorer }) => play(scorer === 'player' ? 'chip' : 'flip'));
        game.output.on('over').subscribe(({ win }) => play(win ? 'win' : 'lose'));
    },
});
