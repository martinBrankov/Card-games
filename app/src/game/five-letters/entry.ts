import { defineGame } from '../base/GameEntry';
import { FiveLettersGame } from './FiveLettersGame';

/** How core starts „Дума от 5 букви“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new FiveLettersGame(settings, host),
    sounds(game: FiveLettersGame, play) {
        game.output.on('typed').subscribe(() => play('click'));
        game.output.on('guessed').subscribe(({ hits }) => play(hits > 0 ? 'chip' : 'flip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('over').subscribe(({ won }) => play(won ? 'win' : 'lose'));
    },
});
