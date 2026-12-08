import { defineGame } from '../base/GameEntry';
import { RailsGame } from './RailsGame';

/** How core starts RailsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new RailsGame(settings, host),
    sounds(game: RailsGame, play) {
        game.output.on('turned').subscribe(() => play('click'));
        game.output.on('joined').subscribe(() => play('deal'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
