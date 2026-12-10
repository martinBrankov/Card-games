import { defineGame } from '../base/GameEntry';
import { CannonsGame } from './CannonsGame';

/** How core starts CannonsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CannonsGame(settings, host),
    sounds(game: CannonsGame, play) {
        game.output.on('fire').subscribe(() => play('flip'));
        game.output.on('boom').subscribe(() => play('deal'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('lost').subscribe(() => play('lose'));
    },
});
