import { defineGame } from '../base/GameEntry';
import { AlphabetGame } from './AlphabetGame';

/** How core starts „Азбука“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new AlphabetGame(settings, host),
    sounds(game: AlphabetGame, play) {
        game.output.on('right').subscribe(() => play('chip'));
        game.output.on('wrong').subscribe(() => play('flip'));
        game.output.on('done').subscribe(() => play('win'));
    },
});
