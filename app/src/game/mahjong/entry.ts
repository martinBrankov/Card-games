import { defineGame } from '../base/GameEntry';
import { MahjongGame } from './MahjongGame';

/** How core starts MahjongGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new MahjongGame(settings, host),
    sounds(game: MahjongGame, play) {
        game.output.on('selected').subscribe(() => play('click'));
        game.output.on('matched').subscribe(() => play('chip'));
        game.output.on('blocked').subscribe(() => play('error'));
        game.output.on('shuffled').subscribe(() => play('deal'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
