import { defineGame } from '../base/GameEntry';
import { BubblesGame } from './BubblesGame';

/** How core starts „Балончета“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BubblesGame(settings, host),
    sounds(game: BubblesGame, play) {
        game.output.on('fired').subscribe(() => play('flip'));
        game.output.on('popped').subscribe(() => play('chip'));
        game.output.on('stuck').subscribe(() => play('click'));
        game.output.on('pushed').subscribe(() => play('notify'));
        game.output.on('won').subscribe(() => play('win'));
        game.output.on('over').subscribe(() => play('lose'));
    },
});
