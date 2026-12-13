import { defineGame } from '../base/GameEntry';
import { ColourSquareGame } from './ColourSquareGame';

/** How core starts „Цветен квадрат“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ColourSquareGame(settings, host),
    sounds(game: ColourSquareGame, play) {
        game.output.on('moved').subscribe(() => play('click'));
        game.output.on('fitted').subscribe(() => play('chip'));
        game.output.on('turned').subscribe(() => play('tick'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
