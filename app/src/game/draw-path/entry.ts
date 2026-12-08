import { defineGame } from '../base/GameEntry';
import { DrawPathGame } from './DrawPathGame';

/** How core starts DrawPathGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new DrawPathGame(settings, host),
    sounds(game: DrawPathGame, play) {
        game.output.on('drawn').subscribe(() => play('click'));
        game.output.on('erased').subscribe(() => play('flip'));
        game.output.on('go').subscribe(() => play('deal'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('failed').subscribe(() => play('lose'));
    },
});
