import { defineGame } from '../base/GameEntry';
import { SpiderGame } from './SpiderGame';

/** How core starts SpiderGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new SpiderGame(settings, host),
    sounds(game: SpiderGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('moved').subscribe(() => play('flip'));
        game.output.on('run').subscribe(() => play('chip'));
        game.output.on('refused').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
