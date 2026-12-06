import { defineGame } from '../base/GameEntry';
import { HangmanGame } from './HangmanGame';

/** How core starts HangmanGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new HangmanGame(settings, host),
    sounds(game: HangmanGame, play) {
        game.output.on('hit').subscribe(() => play('flip'));
        game.output.on('miss').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
