import { defineGame } from '../base/GameEntry';
import { DominoesGame } from './DominoesGame';

/** How core starts „Домино“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new DominoesGame(settings, host),
    sounds(game: DominoesGame, play) {
        game.output.on('played').subscribe(() => play('chip'));
        game.output.on('drew').subscribe(() => play('deal'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('roundOver').subscribe(({ won }) => play(won ? 'win' : 'lose'));
    },
});
