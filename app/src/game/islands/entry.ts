import { defineGame } from '../base/GameEntry';
import { IslandsGame } from './IslandsGame';

/** How core starts „Мостове между острови“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new IslandsGame(settings, host),
    sounds(game: IslandsGame, play) {
        game.output.on('built').subscribe(() => play('click'));
        game.output.on('blocked').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
