import { defineGame } from '../base/GameEntry';
import { DartsGame } from './DartsGame';

/** How core starts „Дартс“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new DartsGame(settings, host),
    sounds(game: DartsGame, play) {
        game.output.on('thrown').subscribe((points) => play(points > 0 ? 'chip' : 'tick'));
        game.output.on('bust').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
