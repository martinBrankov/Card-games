import { defineGame } from '../base/GameEntry';
import { PearlSnakeGame } from './PearlSnakeGame';

/** How core starts PearlSnakeGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PearlSnakeGame(settings, host),
    sounds(game: PearlSnakeGame, play) {
        game.output.on('shot').subscribe(() => play('click'));
        game.output.on('pop').subscribe(() => play('chip'));
        game.output.on('chain').subscribe(() => play('notify'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
