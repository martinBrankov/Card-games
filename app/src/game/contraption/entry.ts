import { defineGame } from '../base/GameEntry';
import { ContraptionGame } from './ContraptionGame';

/** How core starts ContraptionGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ContraptionGame(settings, host),
    sounds(game: ContraptionGame, play) {
        game.output.on('placed').subscribe(() => play('click'));
        game.output.on('turned').subscribe(() => play('flip'));
        game.output.on('started').subscribe(() => play('deal'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('failed').subscribe(() => play('lose'));
    },
});
