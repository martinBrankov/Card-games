import { defineGame } from '../base/GameEntry';
import { BlackPeterGame } from './BlackPeterGame';

/** How core starts BlackPeterGame and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new BlackPeterGame(settings, host),
    sounds(game: BlackPeterGame, play) {
        game.output.on('dealt').subscribe(() => play('deal'));
        game.output.on('drew').subscribe(() => play('flip'));
        game.output.on('pairLaid').subscribe(() => play('chip'));
    },
});
