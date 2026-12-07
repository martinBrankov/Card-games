import { defineGame } from '../base/GameEntry';
import { PlinkoGame } from './PlinkoGame';

/** How core starts PlinkoGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PlinkoGame(settings, host),
    sounds(game: PlinkoGame, play) {
        game.output.on('dropped').subscribe(() => play('click'));
        game.output.on('landed').subscribe(({ multiplier }) => play(multiplier >= 3 ? 'win' : multiplier >= 1 ? 'chip' : 'flip'));
        game.output.on('denied').subscribe(() => play('error'));
        game.output.on('broke').subscribe(() => play('lose'));
    },
});
