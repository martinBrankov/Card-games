import { defineGame } from '../base/GameEntry';
import { TangramGame } from './TangramGame';

/** How core starts „Танграм“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new TangramGame(settings, host),
    sounds(game: TangramGame, play) {
        game.output.on('moved').subscribe(() => play('click'));
        game.output.on('fitted').subscribe(() => play('chip'));
        game.output.on('turned').subscribe(() => play('tick'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
