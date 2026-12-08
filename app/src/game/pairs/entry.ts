import { defineGame } from '../base/GameEntry';
import { PairsGame } from './PairsGame';

/** How core starts PairsGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new PairsGame(settings, host),
    sounds(game: PairsGame, play) {
        game.output.on('opened').subscribe(() => play('flip'));
        game.output.on('matched').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
