import { defineGame } from '../base/GameEntry';
import { AnimalSoundsGame } from './AnimalSoundsGame';

/** How core starts „Звуци на животни“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new AnimalSoundsGame(settings, host),
    sounds(game: AnimalSoundsGame, play) {
        game.output.on('voice').subscribe((voice) => play(voice));
        game.output.on('done').subscribe(() => play('win'));
    },
});
