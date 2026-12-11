import { defineGame } from '../base/GameEntry';
import { CrosswordGame } from './CrosswordGame';

/** How core starts „Кръстословица“ and which sounds go with its output (the registry is generated from game.json + this file). */
export const entry = defineGame({
    create: (settings, host) => new CrosswordGame(settings, host),
    sounds(game: CrosswordGame, play) {
        game.output.on('typed').subscribe(() => play('click'));
        game.output.on('wordDone').subscribe(() => play('chip'));
        game.output.on('won').subscribe(() => play('win'));
    },
});
