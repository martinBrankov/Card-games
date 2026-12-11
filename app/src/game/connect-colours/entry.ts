import { defineGame } from '../base/GameEntry';
import { ConnectColoursGame } from './ConnectColoursGame';

/** How core starts „Свържи цветовете“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new ConnectColoursGame(settings, host),
    sounds(game: ConnectColoursGame, play) {
        game.output.on('joined').subscribe(() => play('chip'));
        game.output.on('cut').subscribe(() => play('tick'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
