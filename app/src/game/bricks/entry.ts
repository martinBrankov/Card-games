import { defineGame } from '../base/GameEntry';
import { BricksGame } from './BricksGame';

/** How core starts „Тухлички“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BricksGame(settings, host),
    sounds(game: BricksGame, play) {
        game.output.on('bounced').subscribe(() => play('tick'));
        game.output.on('hit').subscribe(() => play('click'));
        game.output.on('broke').subscribe(() => play('chip'));
        game.output.on('caught').subscribe(() => play('notify'));
        game.output.on('lost').subscribe(() => play('error'));
        game.output.on('cleared').subscribe(() => play('win'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
