import { defineGame } from '../base/GameEntry';
import { PyramidGame } from './PyramidGame';

/** How core starts PyramidGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PyramidGame(settings, host),
    sounds(game: PyramidGame, play) {
        game.output.on('drawn').subscribe(() => play('flip'));
        game.output.on('chosen').subscribe(() => play('click'));
        game.output.on('removed').subscribe(() => play('chip'));
        game.output.on('refused').subscribe(() => play('error'));
        game.output.on('stuck').subscribe(() => play('lose'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
