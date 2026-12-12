import { defineGame } from '../base/GameEntry';
import { CountingGame } from './CountingGame';

/** How core starts „Броене“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CountingGame(settings, host),
    sounds(game: CountingGame, play) {
        game.output.on('counted').subscribe(() => play('tick'));
        game.output.on('right').subscribe(() => play('chip'));
        game.output.on('wrong').subscribe(() => play('flip'));
        game.output.on('done').subscribe(() => play('win'));
    },
});
