import { defineGame } from '../base/GameEntry';
import { BalloonsGame } from './BalloonsGame';

/** How core starts BalloonsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BalloonsGame(settings, host),
    sounds(game: BalloonsGame, play) {
        game.output.on('popped').subscribe(() => play('chip'));
        game.output.on('wrong').subscribe(() => play('tick'));
        game.output.on('roundDone').subscribe(() => play('win'));
    },
});
