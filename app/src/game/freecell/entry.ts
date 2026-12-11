import { defineGame } from '../base/GameEntry';
import { FreecellGame } from './FreecellGame';

/** How core starts FreecellGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new FreecellGame(settings, host),
    sounds(game: FreecellGame, play) {
        game.output.on('moved').subscribe(() => play('deal'));
        game.output.on('founded').subscribe(() => play('chip'));
        game.output.on('refused').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
