import { defineGame } from '../base/GameEntry';
import { FifteenGame } from './FifteenGame';

/** How core starts FifteenGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new FifteenGame(settings, host),
    sounds(game: FifteenGame, play) {
        game.output.on('slid').subscribe(() => play('click'));
        game.output.on('blocked').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
