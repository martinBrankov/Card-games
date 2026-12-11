import { defineGame } from '../base/GameEntry';
import { NonogramGame } from './NonogramGame';

/** How core starts „Японски кръстословици“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new NonogramGame(settings, host),
    sounds(game: NonogramGame, play) {
        game.output.on('marked').subscribe(() => play('click'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
