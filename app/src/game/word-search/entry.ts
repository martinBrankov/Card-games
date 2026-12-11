import { defineGame } from '../base/GameEntry';
import { WordSearchGame } from './WordSearchGame';

/** How core starts „Търсене на думи“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new WordSearchGame(settings, host),
    sounds(game: WordSearchGame, play) {
        game.output.on('found').subscribe(() => play('chip'));
        game.output.on('missed').subscribe(() => play('error'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
