import { defineGame } from '../base/GameEntry';
import { ColouringGame } from './ColouringGame';

/** How core starts „Оцветяване“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ColouringGame(settings, host),
    sounds(game: ColouringGame, play) {
        game.output.on('picked').subscribe(() => play('tick'));
        game.output.on('painted').subscribe(() => play('chip'));
        game.output.on('wrong').subscribe(() => play('flip'));
        game.output.on('done').subscribe(() => play('win'));
    },
});
