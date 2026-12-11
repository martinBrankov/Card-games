import { defineGame } from '../base/GameEntry';
import { KillerSudokuGame } from './KillerSudokuGame';

/** How core starts „Убийствено судоку“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new KillerSudokuGame(settings, host),
    sounds(game: KillerSudokuGame, play) {
        game.output.on('selected').subscribe(() => play('click'));
        game.output.on('placed').subscribe(({ correct }) => play(correct ? 'flip' : 'error'));
        game.output.on('completed').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
