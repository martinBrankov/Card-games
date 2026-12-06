import { defineGame } from '../base/GameEntry';
import { SudokuGame } from './SudokuGame';

/** How core starts SudokuGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SudokuGame(settings, host),
    sounds(game: SudokuGame, play) {
        game.output.on('selected').subscribe(() => play('click'));
        game.output.on('placed').subscribe(({ correct }) => play(correct ? 'flip' : 'error'));
        game.output.on('completed').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
