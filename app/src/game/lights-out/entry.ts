import { defineGame } from '../base/GameEntry';
import { LightsOutGame } from './LightsOutGame';

/** How core starts „Изгаси светлините“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new LightsOutGame(settings, host),
    sounds(game: LightsOutGame, play) {
        game.output.on('pressed').subscribe(() => play('click'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
